import test from "node:test";
import assert from "node:assert/strict";

import { buildResearchContext } from "../rag/retriever.js";
import { searchTavily, clearSearchCache } from "../tools/searchTool.js";
import { discoverCompany } from "../services/companyDiscoveryService.js";
import { isBlockedDomain } from "../utils/urlSecurity.js";
import {
  buildCommitteeEvidence,
  evaluateBusinessEligibility,
} from "../services/committeeEvidenceService.js";
import { runCommitteeAgent } from "../agents/committeeAgent.js";

test("Retriever formats RAG context using standardized [RAG-N] identifiers", () => {
  const context = buildResearchContext([
    {
      pageContent: "Infosys revenue grew 4.2% YoY.",
      metadata: {
        company: "Infosys",
        title: "Annual Report 2026",
        reportYear: 2026,
        pageNumber: 12,
        source: "https://www.infosys.com/ar.pdf",
      },
    },
  ]);

  assert.match(context, /\[RAG-1\]/);
  assert.equal(context.includes("[EVIDENCE 1]"), false);
});

test("Tavily search does not retry permanent 432 quota errors and retries transient 503 errors", async () => {
  clearSearchCache();
  process.env.TAVILY_API_KEY = "test-tavily-key";

  let quotaCalls = 0;
  await assert.rejects(
    () =>
      searchTavily("Infosys financial results", {
        useCache: false,
        invokeSearchFn: async () => {
          quotaCalls += 1;
          return JSON.stringify({
            detail: { error: "This request exceeds your plan's set usage limit." },
          });
        },
      }),
    (err) => err.code === "TAVILY_QUOTA_EXCEEDED"
  );
  assert.equal(quotaCalls, 1);

  let transientCalls = 0;
  const results = await searchTavily("Infosys market position", {
    useCache: false,
    invokeSearchFn: async () => {
      transientCalls += 1;
      if (transientCalls === 1) {
        const err = new Error("Service Unavailable");
        err.status = 503;
        throw err;
      }
      return {
        results: [
          {
            title: "Infosys overview",
            url: "https://www.infosys.com/about",
            content: "Infosys is a global IT services company.",
            score: 0.9,
          },
        ],
      };
    },
  });
  assert.equal(transientCalls, 2);
  assert.equal(results.length, 1);
});

test("Company discovery keeps public third-party sites as supplementary context while preserving SSRF blocks", async () => {
  const discovery = await discoverCompany("Infosys", {
    searchFn: async () => [
      {
        title: "Infosys - Wikipedia",
        url: "https://en.wikipedia.org/wiki/Infosys",
        content: "Infosys Limited is an Indian multinational corporation.",
      },
      {
        title: "Infosys | Reuters",
        url: "https://www.reuters.com/markets/companies/INFY.NS",
        content: "Infosys company profile.",
      },
      {
        title: "Infosys Official Website",
        url: "https://www.infosys.com/",
        content: "Official corporate website of Infosys Limited.",
      },
      {
        title: "Internal SSRF",
        url: "https://127.0.0.1/admin",
        content: "Blocked",
      },
    ],
  });

  assert.equal(discovery.status, "RESOLVED");
  assert.equal(discovery.officialDomain, "infosys.com");
  assert.equal(discovery.supplementarySources.length, 2);
  assert.equal(isBlockedDomain("localhost"), true);
  assert.equal(isBlockedDomain("169.254.169.254"), true);
  assert.equal(isBlockedDomain("internal.local"), true);
});

test("Committee eligibility supports Level 1 (Broad: >=3 claims, >=2 agents), Level 2 (Partial: >=1 claim), and Level 3 (None: 0 claims)", async () => {
  const broad = evaluateBusinessEligibility({
    claims: [
      { id: "FINANCIAL-CLAIM-1", agent: "financial" },
      { id: "FINANCIAL-CLAIM-2", agent: "financial" },
      { id: "MARKET-CLAIM-1", agent: "market" },
    ],
  });
  assert.equal(broad.eligible, true);
  assert.equal(broad.coverageLevel, "BROAD");

  const partial = evaluateBusinessEligibility({
    claims: [{ id: "MARKET-CLAIM-1", agent: "market" }],
  });
  assert.equal(partial.eligible, false);
  assert.equal(partial.coverageLevel, "PARTIAL");

  const none = evaluateBusinessEligibility({
    claims: [],
    diagnosticReasons: ["TAVILY_QUOTA_EXCEEDED: Plan usage limit exceeded."],
  });
  assert.equal(none.eligible, false);
  assert.equal(none.coverageLevel, "NONE");
  assert.match(none.reasons[0], /TAVILY_QUOTA_EXCEEDED/);
});

test("Committee generates partial report when 1-2 claims exist and preserves business analysis when valuation is unavailable", async () => {
  const partialState = {
    company: "Infosys",
    researchDate: "2026-12-25",
    limitations: ["Annual report evidence is unavailable."],
    agentLimitations: {},
    agentStatus: { market: "PARTIAL", financial: "FAILED", news: "FAILED", risk: "FAILED" },
    marketAnalysis: {
      agent: "market",
      company: "Infosys",
      status: "PARTIAL",
      analysis: { summary: "Strong IT services presence." },
      evidence: {
        annualReport: [],
        web: [
          {
            evidenceId: 1,
            title: "Infosys Market",
            url: "https://www.infosys.com/news",
            content: "Infosys expanded digital cloud services globally.",
          },
        ],
      },
    },
    verificationResults: {
      market: {
        agent: "market",
        verified: true,
        evidenceScore: 100,
        claims: [
          {
            claim: "Infosys expanded digital cloud services globally.",
            status: "SUPPORTED",
            evidenceIds: ["WEB-1"],
            evidenceQuote: "Infosys expanded digital cloud services globally.",
            reason: "Supported by web evidence.",
          },
        ],
      },
    },
  };

  const evidence = buildCommitteeEvidence(partialState);
  assert.equal(evidence.claims.length, 1);

  const partialRes = await runCommitteeAgent(partialState);
  assert.equal(partialRes.coverageLevel, "PARTIAL");
  assert.equal(partialRes.usedLLM, false);
  assert.match(partialRes.report.marketSummary, /MARKET-CLAIM-1/);
  assert.equal(partialRes.report.sources.length, 1);
});
