import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import request from "supertest";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { MongoMemoryServer } from "mongodb-memory-server";
import Research from "../models/research.model.js";
import { ensureResearchIndexes } from "../services/researchRecoveryService.js";
import {
  reserveResearchSlot,
  releaseResearchSlot,
  getActiveResearchCount,
} from "../services/researchExecutionService.js";

const require = createRequire(import.meta.url);
process.env.JWT_SECRET = "test-jwt-secret-for-research-api";
process.env.CLIENT_URL = "http://localhost:5173";

const app = require("../app.cjs");
const User = require("../models/User.cjs");
const redisClient = require("../config/redis.cjs");

let mongoServer;
const memoryRedisStore = new Map();

function createInMemoryRedisMock() {
  return {
    async get(key) {
      return memoryRedisStore.get(key) ?? null;
    },
    async set(key, value) {
      memoryRedisStore.set(key, String(value));
      return "OK";
    },
    async del(key) {
      return memoryRedisStore.delete(key) ? 1 : 0;
    },
    async exists(key) {
      return memoryRedisStore.has(key) ? 1 : 0;
    },
  };
}

function signToken(user) {
  return jwt.sign(
    { id: user._id.toString(), role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: "1h" }
  );
}

describe("Research API (Offline)", () => {
  let userA;
  let userB;
  let tokenA;
  let tokenB;

  before(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri("capitalgraph_v2_api_test"));
    redisClient.setRedisClient(createInMemoryRedisMock());
    await ensureResearchIndexes();
  });

  after(async () => {
    redisClient.setRedisClient(null);
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  beforeEach(async () => {
    memoryRedisStore.clear();
    await Research.deleteMany({});
    await User.deleteMany({});

    userA = await User.create({
      name: "User A",
      email: "usera@example.com",
      password: "hashed-password",
      isEmailVerified: true,
    });
    userB = await User.create({
      name: "User B",
      email: "userb@example.com",
      password: "hashed-password",
      isEmailVerified: true,
    });

    tokenA = signToken(userA);
    tokenB = signToken(userB);
  });

  it("rejects unauthenticated requests with 401", async () => {
    const postRes = await request(app)
      .post("/api/research")
      .send({ company: "Infosys" });
    assert.equal(postRes.status, 401);

    const getRes = await request(app).get("/api/research");
    assert.equal(getRes.status, 401);

    const delRes = await request(app).delete(
      `/api/research/${new mongoose.Types.ObjectId()}`
    );
    assert.equal(delRes.status, 401);
  });

  it("validates inputs and rejects arbitrary maxChunks, invalid IDs, and bad pagination", async () => {
    const missingCompany = await request(app)
      .post("/api/research")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ officialDomain: "infosys.com" });
    assert.equal(missingCompany.status, 400);

    const extraField = await request(app)
      .post("/api/research")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        company: "Infosys",
        officialDomain: "infosys.com",
      });
    assert.equal(extraField.status, 400);

    const extraMaxChunks = await request(app)
      .post("/api/research")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        company: "Infosys",
        maxChunks: 100,
      });
    assert.equal(extraMaxChunks.status, 400);

    const badId = await request(app)
      .get("/api/research/not-a-valid-id")
      .set("Authorization", `Bearer ${tokenA}`);
    assert.equal(badId.status, 400);

    const badPagination = await request(app)
      .get("/api/research?page=0&limit=999")
      .set("Authorization", `Bearer ${tokenA}`);
    assert.equal(badPagination.status, 400);
  });

  it("returns 409 when same user already has RUNNING research and 503 when slot is busy", async () => {
    await Research.create({
      userId: userA._id,
      company: "Infosys",
      officialDomain: "infosys.com",
      executionStatus: "RUNNING",
      researchStatus: "PENDING",
      committeeStatus: "PENDING",
    });

    const dupRes = await request(app)
      .post("/api/research")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ company: "TCS" });
    assert.equal(dupRes.status, 409);

    const slot = reserveResearchSlot();
    assert.ok(slot);
    try {
      const busyRes = await request(app)
        .post("/api/research")
        .set("Authorization", `Bearer ${tokenB}`)
        .send({ company: "TCS" });
      assert.equal(busyRes.status, 503);
      assert.equal(busyRes.headers["retry-after"], "30");
    } finally {
      releaseResearchSlot(slot);
    }
    assert.equal(getActiveResearchCount(), 0);
  });

  it("enforces ownership, masks rejected agent analysis, paginates history, and blocks deleting RUNNING research", async () => {
    const finishedA = await Research.create({
      userId: userA._id,
      company: "Infosys",
      officialDomain: "infosys.com",
      executionStatus: "FINISHED",
      researchStatus: "PARTIAL",
      committeeStatus: "INSUFFICIENT_DATA",
      verdict: "INSUFFICIENT DATA",
      agentResults: {
        financial: {
          agent: "financial",
          status: "PARTIAL",
          analysis: { summary: "SHOULD_BE_HIDDEN_WHEN_UNVERIFIED" },
          limitations: ["Sample only"],
        },
        market: {
          agent: "market",
          status: "SUCCESS",
          analysis: { summary: "VISIBLE_VERIFIED_ANALYSIS" },
          limitations: [],
        },
      },
      verificationResults: {
        financial: {
          agent: "financial",
          verified: false,
          evidenceScore: 50,
          claims: [
            {
              claim: "Unsupported claim",
              status: "UNSUPPORTED",
              evidenceIds: [],
              evidenceQuote: "",
              reason: "No quote",
            },
          ],
          issues: [],
          summary: "Rejected",
        },
        market: {
          agent: "market",
          verified: true,
          evidenceScore: 100,
          claims: [
            {
              claim: "Supported market claim",
              status: "SUPPORTED",
              evidenceIds: ["WEB-1"],
              evidenceQuote: "Supported market claim",
              reason: "OK",
            },
          ],
          issues: [],
          summary: "Verified",
        },
      },
    });

    const runningB = await Research.create({
      userId: userB._id,
      company: "Wipro",
      officialDomain: "wipro.com",
      executionStatus: "RUNNING",
      researchStatus: "PENDING",
      committeeStatus: "PENDING",
    });

    // User A history only shows User A's report
    const histA = await request(app)
      .get("/api/research?page=1&limit=10")
      .set("Authorization", `Bearer ${tokenA}`);
    assert.equal(histA.status, 200);
    assert.equal(histA.body.data.length, 1);
    assert.equal(histA.body.data[0].company, "Infosys");
    assert.equal(histA.body.pagination.total, 1);

    // User A gets own report: rejected financial analysis is masked, unsupported claims excluded
    const getA = await request(app)
      .get(`/api/research/${finishedA._id}`)
      .set("Authorization", `Bearer ${tokenA}`);
    assert.equal(getA.status, 200);
    assert.equal(getA.body.data.agentResults.financial.verified, false);
    assert.equal(getA.body.data.agentResults.financial.analysis, null);
    assert.equal(getA.body.data.agentResults.market.verified, true);
    assert.deepEqual(getA.body.data.agentResults.market.analysis, {
      summary: "VISIBLE_VERIFIED_ANALYSIS",
    });
    assert.equal(
      getA.body.data.verificationResults.financial.supportedClaims.length,
      0
    );

    // User B cannot access or delete User A's report
    const forbiddenGet = await request(app)
      .get(`/api/research/${finishedA._id}`)
      .set("Authorization", `Bearer ${tokenB}`);
    assert.equal(forbiddenGet.status, 404);

    const forbiddenDel = await request(app)
      .delete(`/api/research/${finishedA._id}`)
      .set("Authorization", `Bearer ${tokenB}`);
    assert.equal(forbiddenDel.status, 404);

    // User B cannot delete RUNNING research (409)
    const delRunning = await request(app)
      .delete(`/api/research/${runningB._id}`)
      .set("Authorization", `Bearer ${tokenB}`);
    assert.equal(delRunning.status, 409);

    // User A can delete FINISHED research (200)
    const delFinished = await request(app)
      .delete(`/api/research/${finishedA._id}`)
      .set("Authorization", `Bearer ${tokenA}`);
    assert.equal(delFinished.status, 200);
  });
});
