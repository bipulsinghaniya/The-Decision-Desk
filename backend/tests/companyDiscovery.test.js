import { describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { discoverCompany } from "../services/companyDiscoveryService.js";
import { researchRequestSchema } from "../schemas/researchRequestSchema.js";
import {
  executeResearch,
  reserveResearchSlot,
  releaseResearchSlot,
  getActiveResearchCount,
} from "../services/researchExecutionService.js";
import {
  initializeResearchProgress,
  getResearchEvents,
  resetResearchProgressForTests,
} from "../services/researchProgressService.js";

describe("Company Discovery & Execution Integration (Offline)", () => {
  it("1. Valid company name resolves official domain", async () => {
    const result = await discoverCompany("NVIDIA", {
      searchFn: async (query) => {
        if (query.includes("investor")) {
          return [
            {
              title: "NVIDIA Corporation - Investor Relations",
              url: "https://investor.nvidia.com/financial-info/annual-reports",
              content: "Official NVIDIA investor relations and annual report.",
            },
          ];
        }
        return [
          {
            title: "NVIDIA Official Corporate Website",
            url: "https://www.nvidia.com/en-us/",
            content: "NVIDIA official website.",
          },
          {
            title: "NVIDIA on Wikipedia",
            url: "https://en.wikipedia.org/wiki/Nvidia",
            content: "Wikipedia article.",
          },
        ];
      },
    });

    assert.equal(result.status, "RESOLVED");
    assert.equal(result.officialDomain, "nvidia.com");
    assert.ok(result.sources.length >= 1);
  });

  it("2-4. Request schema accepts company-only POST and rejects empty or extra fields", () => {
    assert.equal(researchRequestSchema.safeParse({ company: "NVIDIA" }).success, true);
    assert.equal(researchRequestSchema.safeParse({ company: "" }).success, false);
    assert.equal(
      researchRequestSchema.safeParse({ company: "NVIDIA", officialDomain: "nvidia.com" }).success,
      false
    );
    assert.equal(
      researchRequestSchema.safeParse({ company: "NVIDIA", maxChunks: 20 }).success,
      false
    );
  });

  it("5-6. Excludes unrelated news, social media, and aggregator websites", async () => {
    const result = await discoverCompany("Infosys", {
      searchFn: async () => [
        {
          title: "Infosys Official News - Reuters",
          url: "https://www.reuters.com/companies/INFY.NS",
          content: "Infosys official corporate news",
        },
        {
          title: "Infosys LinkedIn",
          url: "https://www.linkedin.com/company/infosys",
          content: "Infosys official LinkedIn",
        },
        {
          title: "Infosys Official Website",
          url: "https://www.infosys.com/",
          content: "Infosys corporate website and investor relations",
        },
      ],
    });

    assert.equal(result.status, "RESOLVED");
    assert.equal(result.officialDomain, "infosys.com");
  });

  it("7. Rejects ambiguous company identity safely", async () => {
    const result = await discoverCompany("Apex", {
      searchFn: async () => [
        {
          title: "Apex Systems Official Corporate Website",
          url: "https://www.apexsystems.com/",
          content: "Apex official corporate website",
        },
        {
          title: "Apex Tool Group Official Corporate Website",
          url: "https://www.apextoolgroup.com/",
          content: "Apex official corporate website",
        },
      ],
    });

    assert.equal(result.status, "AMBIGUOUS");
    assert.equal(result.officialDomain, null);
  });

  it("8. Returns NOT_FOUND when no search results exist", async () => {
    const result = await discoverCompany("NonExistentCorpXYZ", {
      searchFn: async () => [],
    });

    assert.equal(result.status, "NOT_FOUND");
    assert.equal(result.officialDomain, null);
  });

  it("9. Returns safe FAILED status when Tavily throws", async () => {
    const result = await discoverCompany("Infosys", {
      searchFn: async () => {
        throw new Error("Tavily network error with secret token");
      },
    });

    assert.equal(result.status, "FAILED");
    assert.equal(result.officialDomain, null);
  });

  it("10. Rejects unsafe/internal domains (localhost, private IP, .internal)", async () => {
    const result = await discoverCompany("Localhost", {
      searchFn: async () => [
        {
          title: "Localhost official corporate website",
          url: "https://localhost/admin",
          content: "Localhost official website",
        },
        {
          title: "Internal metadata",
          url: "https://metadata.google.internal/",
          content: "Internal",
        },
      ],
    });

    assert.equal(result.status, "NOT_FOUND");
    assert.equal(result.officialDomain, null);
  });

  it("11. Handles legitimate investor-relations subdomains and multi-level TLDs", async () => {
    const result = await discoverCompany("TCS", {
      searchFn: async () => [
        {
          title: "TCS Investor Relations",
          url: "https://investor.tcs.co.in/annual-reports",
          content: "TCS investor relations official annual report",
        },
      ],
    });

    assert.equal(result.status, "RESOLVED");
    assert.equal(result.officialDomain, "tcs.co.in");
  });

  it("12-14. Discovery failure skips LangGraph, releases slot, and resolved domain is persisted before workflow execution", async () => {
    resetResearchProgressForTests();
    const id1 = new mongoose.Types.ObjectId();
    let workflowCalled = false;
    const updates = [];

    const mockModel1 = {
      async findOne() {
        return { _id: id1, company: "AmbiguousCo", officialDomain: null, executionStatus: "RUNNING" };
      },
      async updateOne(_filter, update) {
        updates.push(update.$set);
        return { matchedCount: 1 };
      },
    };

    const slot1 = reserveResearchSlot();
    assert.ok(slot1);
    try {
      await executeResearch(id1, {
        ResearchModel: mockModel1,
        discover: async () => ({ company: "AmbiguousCo", officialDomain: null, status: "AMBIGUOUS", sources: [] }),
        workflow: async () => {
          workflowCalled = true;
          return {};
        },
      });
    } finally {
      releaseResearchSlot(slot1);
    }

    assert.equal(workflowCalled, false);
    assert.equal(getActiveResearchCount(), 0);
    assert.equal(updates[0].executionStatus, "FAILED");
    assert.equal(updates[0].companyDiscovery.status, "AMBIGUOUS");

    // Now test RESOLVED path persists domain BEFORE workflow runs
    const id2 = new mongoose.Types.ObjectId();
    const callOrder = [];
    const mockModel2 = {
      async findOne() {
        return { _id: id2, company: "Infosys", officialDomain: null, executionStatus: "RUNNING" };
      },
      async updateOne(_filter, update) {
        if (update.$set.officialDomain) {
          callOrder.push(`persisted:${update.$set.officialDomain}`);
        } else if (update.$set.executionStatus === "FINISHED") {
          callOrder.push("finished");
        }
        return { matchedCount: 1 };
      },
    };

    initializeResearchProgress(id2);
    await executeResearch(id2, {
      ResearchModel: mockModel2,
      discover: async () => {
        callOrder.push("discovered");
        return { company: "Infosys", officialDomain: "infosys.com", status: "RESOLVED", sources: [] };
      },
      workflow: async ({ officialDomain }) => {
        callOrder.push(`workflow:${officialDomain}`);
        return { status: "PARTIAL", committeeStatus: "INSUFFICIENT_DATA", finalReport: { verdict: "INSUFFICIENT DATA" } };
      },
    });

    assert.deepEqual(callOrder, [
      "discovered",
      "persisted:infosys.com",
      "workflow:infosys.com",
      "finished",
    ]);

    const events = getResearchEvents(id2);
    assert.ok(events.some((e) => e.type === "DISCOVERING_COMPANY"));
    assert.ok(events.some((e) => e.type === "COMPANY_RESOLVED" && e.data.officialDomain === "infosys.com"));
  });
});
