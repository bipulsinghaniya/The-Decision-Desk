import test from "node:test";
import assert from "node:assert/strict";
import {
  createInitialProgress,
  researchProgressReducer,
} from "../src/utils/researchProgressReducer.js";
import { formatResearchEvent } from "../src/utils/formatResearchEvent.js";
import { normalizeResearchReport } from "../src/utils/normalizeResearchReport.js";
import {
  normalizeHistoryReport,
  filterHistoryReports,
  computeHistoryStats,
} from "../src/utils/historyUtils.js";
import { safeExternalUrl } from "../src/utils/safeExternalUrl.js";

test("End-to-end SSE reducer + formatter handles discovery, retry, and completion", () => {
  let state = createInitialProgress();
  const events = [
    { id: 1, type: "RESEARCH_STARTED", data: {} },
    { id: 2, type: "DISCOVERING_COMPANY", data: {} },
    { id: 3, type: "COMPANY_RESOLVED", data: { officialDomain: "infosys.com" } },
    { id: 4, type: "DOCUMENT_PREPARING", data: {} },
    { id: 5, type: "DOCUMENT_READY", data: { sample: true } },
    { id: 6, type: "AGENT_STARTED", data: { agent: "financial" } },
    { id: 7, type: "VERIFICATION_FAILED", data: { agent: "financial", evidenceScore: 50, verified: false } },
    { id: 8, type: "RETRY_STARTED", data: { agent: "financial", attempt: 2 } },
    { id: 9, type: "VERIFICATION_PASSED", data: { agent: "financial", evidenceScore: 90, verified: true } },
    { id: 10, type: "COMMITTEE_SKIPPED", data: {} },
    { id: 11, type: "RESEARCH_COMPLETED", data: { verdict: "INSUFFICIENT DATA" } },
  ];

  for (const evt of events) {
    state = researchProgressReducer(state, evt);
    assert.equal(typeof formatResearchEvent(evt), "string");
    assert.ok(formatResearchEvent(evt).length > 0);
  }

  assert.equal(state.officialDomain, "infosys.com");
  assert.equal(state.sample, true);
  assert.equal(state.agents.financial.status, "VERIFIED");
  assert.equal(state.agents.financial.attempt, 2);
  assert.equal(state.agents.financial.evidenceScore, 90);
  assert.equal(state.committeeStatus, "FALLBACK_REPORT");
  assert.equal(state.executionStatus, "FINISHED");
});

test("Report + History normalization and unsafe URL filtering stay consistent", () => {
  const apiDoc = {
    _id: "rep123",
    company: "Infosys",
    officialDomain: "infosys.com",
    executionStatus: "FINISHED",
    researchStatus: "PARTIAL",
    committeeStatus: "INSUFFICIENT_DATA",
    verdict: "INSUFFICIENT DATA",
    durationMs: 75598,
    agentResults: {
      financial: { verified: false, status: "SUCCESS", analysis: { summary: "HIDDEN" } },
      market: { verified: true, status: "SUCCESS", analysis: { summary: "VISIBLE" } },
    },
    verificationResults: {
      financial: { agent: "financial", verified: false, evidenceScore: 100, supportedClaims: [] },
      market: { agent: "market", verified: true, evidenceScore: 90, supportedClaims: [{ claim: "C1", status: "SUPPORTED" }] },
    },
    committeeMetadata: {
      verifiedAgents: ["market"],
      supportedClaimCount: 1,
      usedLLM: false,
      sampleReport: true,
      evidence: [
        { id: "MARKET-CLAIM-1", agent: "market", claim: "C1", sources: [{ url: "https://infosys.com/ar.pdf" }] },
        { id: "FINANCIAL-CLAIM-1", agent: "financial", claim: "Rejected", sources: [{ url: "javascript:alert(1)" }] },
      ],
    },
    finalReport: {
      verdict: "INSUFFICIENT DATA",
      executiveSummary: "Summary [MARKET-CLAIM-1]",
      sources: ["https://infosys.com/ar.pdf", "javascript:alert(1)"],
    },
  };

  const report = normalizeResearchReport(apiDoc);
  assert.equal(report.agents.find((a) => a.agent === "financial").analysis, null);
  assert.equal(report.evidence.length, 1);
  assert.equal(safeExternalUrl(report.sources[1]), null);

  const histItem = normalizeHistoryReport(apiDoc);
  assert.equal(histItem.id, "rep123");
  assert.equal(histItem.verdict, "INSUFFICIENT DATA");
  assert.equal(filterHistoryReports([histItem], { search: "info" }).length, 1);
  assert.deepEqual(computeHistoryStats([histItem], 1), {
    total: 1,
    finishedOnPage: 1,
    runningOnPage: 0,
    failedOnPage: 0,
  });
});
