import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import Research from "../models/research.model.js";
import { executeResearch } from "../services/researchExecutionService.js";
import { RESEARCH_EVENTS } from "../config/researchEvents.js";
import {
  getResearchEvents,
  initializeResearchProgress,
  publishResearchEvent,
  resetResearchProgressForTests,
} from "../services/researchProgressService.js";

let mongoServer;

describe("Workflow Progress Integration (Offline)", () => {
  before(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri("capitalgraph_v2_prog_test"));
  });

  after(async () => {
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  beforeEach(async () => {
    resetResearchProgressForTests();
    await Research.deleteMany({});
  });

  it("emits ordered progress events and RESEARCH_COMPLETED only after MongoDB persistence", async () => {
    const doc = await Research.create({
      userId: new mongoose.Types.ObjectId(),
      company: "Infosys",
      officialDomain: "infosys.com",
      executionStatus: "RUNNING",
    });

    await executeResearch(doc._id, {
      initProgress: initializeResearchProgress,
      publishEvent: publishResearchEvent,
      workflow: async ({ onProgress }) => {
        onProgress(RESEARCH_EVENTS.DOCUMENT_PREPARING);
        onProgress(RESEARCH_EVENTS.DOCUMENT_READY, { sample: true });
        onProgress(RESEARCH_EVENTS.AGENT_STARTED, { agent: "financial", attempt: 1 });
        onProgress(RESEARCH_EVENTS.AGENT_COMPLETED, {
          agent: "financial",
          attempt: 1,
          status: "PARTIAL",
        });
        onProgress(RESEARCH_EVENTS.VERIFICATION_STARTED, {
          agent: "financial",
          attempt: 1,
        });
        onProgress(RESEARCH_EVENTS.VERIFICATION_FAILED, {
          agent: "financial",
          attempt: 1,
          verified: false,
          evidenceScore: 60,
        });
        onProgress(RESEARCH_EVENTS.RETRY_STARTED, { agent: "financial", attempt: 2 });
        onProgress(RESEARCH_EVENTS.COMMITTEE_STARTED);
        onProgress(RESEARCH_EVENTS.COMMITTEE_SKIPPED, {
          status: "INSUFFICIENT_DATA",
          usedLLM: false,
          supportedClaimCount: 0,
        });
        return {
          company: "Infosys",
          status: "PARTIAL",
          committeeStatus: "INSUFFICIENT_DATA",
          attempts: { financial: 2, market: 1, news: 1, risk: 1 },
          finalReport: { company: "Infosys", verdict: "INSUFFICIENT DATA" },
          verificationResults: {},
          limitations: [],
        };
      },
    });

    const events = getResearchEvents(doc._id.toString(), 0);
    const types = events.map((e) => e.type);
    assert.equal(types[0], RESEARCH_EVENTS.RESEARCH_STARTED);
    assert.ok(types.includes(RESEARCH_EVENTS.RETRY_STARTED));
    assert.ok(types.includes(RESEARCH_EVENTS.COMMITTEE_SKIPPED));
    assert.equal(types[types.length - 2], RESEARCH_EVENTS.REPORT_SAVING);
    assert.equal(types[types.length - 1], RESEARCH_EVENTS.RESEARCH_COMPLETED);
  });

  it("emits RESEARCH_FAILED and never RESEARCH_COMPLETED when persistence fails", async () => {
    const docId = new mongoose.Types.ObjectId();

    const fakeModel = {
      async findOne() {
        return { _id: docId, company: "Infosys", officialDomain: "infosys.com" };
      },
      async updateOne() {
        throw new Error("Simulated DB outage");
      },
    };

    await assert.rejects(() =>
      executeResearch(docId, {
        ResearchModel: fakeModel,
        initProgress: initializeResearchProgress,
        publishEvent: publishResearchEvent,
        workflow: async () => ({
          company: "Infosys",
          status: "PARTIAL",
          committeeStatus: "INSUFFICIENT_DATA",
          finalReport: { company: "Infosys", verdict: "INSUFFICIENT DATA" },
        }),
      })
    );

    const events = getResearchEvents(docId.toString(), 0);
    const types = events.map((e) => e.type);
    assert.ok(!types.includes(RESEARCH_EVENTS.RESEARCH_COMPLETED));
    assert.equal(types[types.length - 1], RESEARCH_EVENTS.RESEARCH_FAILED);
  });
});
