import test from "node:test";
import assert from "node:assert/strict";
import { buildResearchSnapshot } from "../services/researchPersistenceService.js";
import { researchRequestSchema } from "../schemas/researchRequestSchema.js";
import {
  assertSafeRemoteUrl,
  isPrivateOrReservedIp,
} from "../utils/urlSecurity.js";

test("buildResearchSnapshot strips raw evidence/embeddings and preserves attempts, scores, report, and sample limitations", () => {
  const state = {
    company: "Infosys",
    documentId: "abc-sample-20",
    documentInfo: { sample: true },
    maxChunks: 20,
    status: "PARTIAL",
    committeeStatus: "INSUFFICIENT_DATA",
    attempts: { financial: 2, market: 1, news: 2, risk: 1 },
    limitations: ["Only sample annual report chunks are indexed."],
    agentLimitations: {
      financial: ["Only a sample of the annual report is indexed."],
      market: [],
      news: [],
      risk: [],
    },
    failedAgents: ["financial", "news"],
    financialAnalysis: {
      agent: "financial",
      company: "Infosys",
      status: "PARTIAL",
      analysis: { summary: "Financial summary" },
      evidence: {
        annualReport: [{ content: "RAW_PDF_FULL_TEXT_SHOULD_NOT_BE_STORED" }],
        web: [{ content: "RAW_TAVILY_RESPONSE_SHOULD_NOT_BE_STORED" }],
      },
      embedding: [0.1, 0.2, 0.3],
      limitations: ["Only a sample of the annual report is indexed."],
      generatedAt: "2026-12-06T00:00:00.000Z",
    },
    marketAnalysis: {
      agent: "market",
      company: "Infosys",
      status: "SUCCESS",
      analysis: { summary: "Market summary" },
      evidence: { annualReport: [], web: [] },
      limitations: [],
    },
    newsAnalysis: null,
    riskAnalysis: null,
    verificationResults: {
      financial: {
        agent: "financial",
        verified: false,
        evidenceScore: 60,
        claims: [
          {
            claim: "Unsupported claim",
            status: "UNSUPPORTED",
            evidenceIds: [],
            evidenceQuote: "",
            reason: "Missing evidence",
          },
        ],
        issues: [],
        summary: "Failed verification",
        failureType: "EVIDENCE_REJECTED",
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
            reason: "Verified",
          },
        ],
        issues: [],
        summary: "Passed",
        failureType: null,
      },
    },
    finalReport: {
      company: "Infosys",
      verdict: "INSUFFICIENT DATA",
      limitations: ["Educational investment research only."],
    },
    committeeMetadata: {
      verifiedAgents: ["market"],
      excludedAgents: ["financial", "news", "risk"],
      supportedClaimCount: 1,
      usedLLM: false,
      sampleReport: true,
      evidence: [],
    },
  };

  const snapshot = buildResearchSnapshot(state, 1234);

  assert.equal(snapshot.executionStatus, "FINISHED");
  assert.equal(snapshot.researchStatus, "PARTIAL");
  assert.equal(snapshot.committeeStatus, "INSUFFICIENT_DATA");
  assert.equal(snapshot.verdict, "INSUFFICIENT DATA");
  assert.equal(snapshot.durationMs, 1234);
  assert.deepEqual(snapshot.attempts, {
    financial: 2,
    market: 1,
    news: 2,
    risk: 1,
  });
  assert.equal(snapshot.verificationResults.market.evidenceScore, 100);
  assert.equal(snapshot.documentInfo.sample, true);
  assert.equal(snapshot.documentInfo.maxChunks, 20);
  assert.ok(
    snapshot.limitations.some((l) => l.includes("sample"))
  );

  const serialized = JSON.stringify(snapshot);
  assert.ok(!serialized.includes("RAW_PDF_FULL_TEXT_SHOULD_NOT_BE_STORED"));
  assert.ok(!serialized.includes("RAW_TAVILY_RESPONSE_SHOULD_NOT_BE_STORED"));
  assert.equal(snapshot.agentResults.financial.evidence, undefined);
  assert.equal(snapshot.agentResults.financial.embedding, undefined);
});

test("researchRequestSchema accepts company-only input and rejects extra fields", () => {
  assert.equal(
    researchRequestSchema.safeParse({
      company: "Infosys",
      officialDomain: "infosys.com",
    }).success,
    false
  );

  assert.equal(
    researchRequestSchema.safeParse({
      company: "Infosys",
      maxChunks: 500,
    }).success,
    false
  );

  assert.equal(
    researchRequestSchema.safeParse({
      company: " ",
    }).success,
    false
  );

  assert.equal(
    researchRequestSchema.safeParse({
      company: "Infosys",
    }).success,
    true
  );
});

test("assertSafeRemoteUrl blocks private, loopback, metadata IPs, HTTP, and domain mismatches", async () => {
  assert.equal(isPrivateOrReservedIp("127.0.0.1"), true);
  assert.equal(isPrivateOrReservedIp("10.0.0.1"), true);
  assert.equal(isPrivateOrReservedIp("169.254.169.254"), true);
  assert.equal(isPrivateOrReservedIp("192.168.1.10"), true);
  assert.equal(isPrivateOrReservedIp("::1"), true);
  assert.equal(isPrivateOrReservedIp("93.184.216.34"), false);

  await assert.rejects(() =>
    assertSafeRemoteUrl("http://infosys.com/report.pdf", "infosys.com")
  );

  await assert.rejects(() =>
    assertSafeRemoteUrl("https://evil.example/report.pdf", "infosys.com")
  );

  await assert.rejects(() =>
    assertSafeRemoteUrl(
      "https://infosys.com/report.pdf",
      "infosys.com",
      async () => [{ address: "127.0.0.1", family: 4 }]
    )
  );

  const safeUrl = await assertSafeRemoteUrl(
    "https://www.infosys.com/report.pdf",
    "infosys.com",
    async () => [{ address: "93.184.216.34", family: 4 }]
  );
  assert.equal(safeUrl.hostname, "www.infosys.com");
});
