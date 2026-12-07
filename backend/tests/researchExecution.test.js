import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import Research from "../models/research.model.js";
import {
  DEFAULT_MAX_CHUNKS,
  reserveResearchSlot,
  releaseResearchSlot,
  getActiveResearchCount,
  executeResearch,
} from "../services/researchExecutionService.js";
import {
  ensureResearchIndexes,
  recoverInterruptedResearch,
} from "../services/researchRecoveryService.js";

let mongoServer;

describe("Research Execution & Recovery (Offline)", () => {
  before(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri("capitalgraph_v2_exec_test"));
    await ensureResearchIndexes();
  });

  after(async () => {
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  beforeEach(async () => {
    await Research.deleteMany({});
  });

  it("reserves and releases execution slot around success and failure", async () => {
    assert.equal(getActiveResearchCount(), 0);
    const slot = reserveResearchSlot();
    assert.ok(slot);
    assert.equal(getActiveResearchCount(), 1);
    assert.equal(reserveResearchSlot(), null);

    releaseResearchSlot(slot);
    assert.equal(getActiveResearchCount(), 0);
  });

  it("executes mocked workflow with DEFAULT_MAX_CHUNKS=20 and persists PARTIAL/INSUFFICIENT DATA", async () => {
    const userId = new mongoose.Types.ObjectId();
    const doc = await Research.create({
      userId,
      company: "Infosys",
      officialDomain: "infosys.com",
      executionStatus: "RUNNING",
      researchStatus: "PENDING",
      committeeStatus: "PENDING",
    });

    let receivedMaxChunks = null;

    await executeResearch(doc._id, {
      workflow: async (input) => {
        receivedMaxChunks = input.maxChunks;
        return {
          company: "Infosys",
          documentId: "doc-sample-20",
          documentInfo: { sample: true },
          maxChunks: input.maxChunks,
          status: "PARTIAL",
          committeeStatus: "INSUFFICIENT_DATA",
          attempts: { financial: 2, market: 1, news: 2, risk: 1 },
          failedAgents: ["financial", "news"],
          limitations: ["Only sample annual report chunks are indexed."],
          agentLimitations: {},
          finalReport: {
            company: "Infosys",
            verdict: "INSUFFICIENT DATA",
            limitations: ["Sample limitation"],
          },
          verificationResults: {},
          committeeMetadata: {
            verifiedAgents: ["market", "risk"],
            excludedAgents: ["financial", "news"],
            supportedClaimCount: 4,
            usedLLM: false,
            sampleReport: true,
          },
        };
      },
    });

    assert.equal(receivedMaxChunks, DEFAULT_MAX_CHUNKS);
    const updated = await Research.findById(doc._id).lean();
    assert.equal(updated.executionStatus, "FINISHED");
    assert.equal(updated.researchStatus, "PARTIAL");
    assert.equal(updated.committeeStatus, "INSUFFICIENT_DATA");
    assert.equal(updated.verdict, "INSUFFICIENT DATA");
    assert.equal(updated.finalReport.verdict, "INSUFFICIENT DATA");
  });

  it("marks executionStatus=FAILED and hides raw provider error on workflow exception", async () => {
    const userId = new mongoose.Types.ObjectId();
    const doc = await Research.create({
      userId,
      company: "Infosys",
      officialDomain: "infosys.com",
      executionStatus: "RUNNING",
      researchStatus: "PENDING",
      committeeStatus: "PENDING",
    });

    await executeResearch(doc._id, {
      workflow: async () => {
        throw new Error("SECRET_API_KEY_12345 provider internal trace");
      },
    });

    const updated = await Research.findById(doc._id).lean();
    assert.equal(updated.executionStatus, "FAILED");
    assert.equal(updated.researchStatus, "FAILED");
    assert.equal(updated.committeeStatus, "FAILED");
    assert.equal(
      updated.errorMessage,
      "Research execution failed. Please try again."
    );
    assert.ok(!updated.errorMessage.includes("SECRET_API_KEY_12345"));
  });

  it("recovers interrupted RUNNING records without modifying FINISHED records", async () => {
    const userId = new mongoose.Types.ObjectId();
    const runningDoc = await Research.create({
      userId,
      company: "Infosys",
      officialDomain: "infosys.com",
      executionStatus: "RUNNING",
      researchStatus: "PENDING",
      committeeStatus: "PENDING",
    });

    const finishedDoc = await Research.create({
      userId: new mongoose.Types.ObjectId(),
      company: "TCS",
      officialDomain: "tcs.com",
      executionStatus: "FINISHED",
      researchStatus: "PARTIAL",
      committeeStatus: "INSUFFICIENT_DATA",
      verdict: "INSUFFICIENT DATA",
    });

    const recoveredCount = await recoverInterruptedResearch();
    assert.equal(recoveredCount, 1);

    const afterRunning = await Research.findById(runningDoc._id).lean();
    assert.equal(afterRunning.executionStatus, "FAILED");
    assert.equal(afterRunning.researchStatus, "FAILED");
    assert.equal(afterRunning.committeeStatus, "FAILED");
    assert.ok(afterRunning.errorMessage.includes("server restart"));

    const afterFinished = await Research.findById(finishedDoc._id).lean();
    assert.equal(afterFinished.executionStatus, "FINISHED");
    assert.equal(afterFinished.researchStatus, "PARTIAL");
  });
});
