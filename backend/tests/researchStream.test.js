import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import http from "node:http";
import request from "supertest";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { MongoMemoryServer } from "mongodb-memory-server";
import Research from "../models/research.model.js";
import { RESEARCH_EVENTS } from "../config/researchEvents.js";
import {
  initializeResearchProgress,
  publishResearchEvent,
  resetResearchProgressForTests,
} from "../services/researchProgressService.js";

const require = createRequire(import.meta.url);
process.env.JWT_SECRET = "test-jwt-secret-for-sse-stream";
process.env.CLIENT_URL = "http://localhost:5173";

const app = require("../app.cjs");
const User = require("../models/User.cjs");
const redisClient = require("../config/redis.cjs");

let mongoServer;
const memoryRedisStore = new Map();

function signToken(user) {
  return jwt.sign(
    { id: user._id.toString(), role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: "1h" }
  );
}

describe("Research SSE Stream API (Offline)", () => {
  let userA;
  let userB;
  let tokenA;
  let tokenB;

  before(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri("capitalgraph_v2_sse_test"));
    redisClient.setRedisClient({
      async get(k) {
        return memoryRedisStore.get(k) ?? null;
      },
      async set(k, v) {
        memoryRedisStore.set(k, String(v));
        return "OK";
      },
      async exists(k) {
        return memoryRedisStore.has(k) ? 1 : 0;
      },
    });
  });

  after(async () => {
    redisClient.setRedisClient(null);
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  beforeEach(async () => {
    resetResearchProgressForTests();
    await Research.deleteMany({});
    await User.deleteMany({});

    userA = await User.create({
      name: "User A",
      email: "a@example.com",
      password: "hash",
      isEmailVerified: true,
    });
    userB = await User.create({
      name: "User B",
      email: "b@example.com",
      password: "hash",
      isEmailVerified: true,
    });
    tokenA = signToken(userA);
    tokenB = signToken(userB);
  });

  it("rejects unauthenticated, invalid ID, invalid cursor, and other user SSE requests", async () => {
    const r401 = await request(app).get(
      `/api/research/${new mongoose.Types.ObjectId()}/events`
    );
    assert.equal(r401.status, 401);

    const r400Id = await request(app)
      .get("/api/research/bad-id/events")
      .set("Authorization", `Bearer ${tokenA}`);
    assert.equal(r400Id.status, 400);

    const r400Cursor = await request(app)
      .get(`/api/research/${new mongoose.Types.ObjectId()}/events`)
      .set("Authorization", `Bearer ${tokenA}`)
      .set("Last-Event-ID", "-5");
    assert.equal(r400Cursor.status, 400);

    const docA = await Research.create({
      userId: userA._id,
      company: "Infosys",
      officialDomain: "infosys.com",
      executionStatus: "RUNNING",
    });

    const r404 = await request(app)
      .get(`/api/research/${docA._id}/events`)
      .set("Authorization", `Bearer ${tokenB}`);
    assert.equal(r404.status, 404);
  });

  it("streams status and closes for already completed research", async () => {
    const finished = await Research.create({
      userId: userA._id,
      company: "Infosys",
      officialDomain: "infosys.com",
      executionStatus: "FINISHED",
      researchStatus: "PARTIAL",
    });

    const res = await request(app)
      .get(`/api/research/${finished._id}/events`)
      .set("Authorization", `Bearer ${tokenA}`);

    assert.equal(res.status, 200);
    assert.ok(res.headers["content-type"].includes("text/event-stream"));
    assert.ok(res.text.includes("event: status"));
    assert.ok(res.text.includes('"executionStatus":"FINISHED"'));
  });

  it("replays buffered events, delivers live events, and closes on terminal event", async () => {
    const running = await Research.create({
      userId: userA._id,
      company: "Infosys",
      officialDomain: "infosys.com",
      executionStatus: "RUNNING",
    });
    const id = running._id.toString();

    initializeResearchProgress(id);
    publishResearchEvent(id, RESEARCH_EVENTS.RESEARCH_STARTED);
    publishResearchEvent(id, RESEARCH_EVENTS.AGENT_STARTED, {
      agent: "financial",
      attempt: 1,
    });

    const server = http.createServer(app);
    await new Promise((r) => server.listen(0, r));
    const { port } = server.address();

    try {
      const response = await fetch(
        `http://127.0.0.1:${port}/api/research/${id}/events`,
        {
          headers: {
            Authorization: `Bearer ${tokenA}`,
            "Last-Event-ID": "1",
          },
        }
      );
      assert.equal(response.status, 200);

      setTimeout(() => {
        publishResearchEvent(id, RESEARCH_EVENTS.RESEARCH_COMPLETED, {
          status: "PARTIAL",
          verdict: "INSUFFICIENT DATA",
        });
      }, 50);

      const text = await response.text();
      assert.ok(!text.includes('"id":1,"researchId"'));
      assert.ok(text.includes("id: 2\nevent: progress"));
      assert.ok(text.includes("RESEARCH_COMPLETED"));
    } finally {
      await new Promise((r) => server.close(r));
    }
  });
});
