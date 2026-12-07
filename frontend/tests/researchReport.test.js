import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { normalizeResearchReport } from "../src/utils/normalizeResearchReport.js";
import {
  formatDuration,
  formatReportDate,
  getVerdictStyle,
} from "../src/utils/reportFormatters.js";
import { safeExternalUrl } from "../src/utils/safeExternalUrl.js";

const frontendRoot = path.resolve(import.meta.dirname, "..");

function createSampleResearch(overrides = {}) {
  return {
    _id: "6b15afef567f85baac17e475",
    company: "Infosys",
    officialDomain: "infosys.com",
    executionStatus: "FINISHED",
    researchStatus: "PARTIAL",
    committeeStatus: "INSUFFICIENT_DATA",
    verdict: "INSUFFICIENT DATA",
    durationMs: 93655,
    createdAt: "2026-12-06T18:56:00.000Z",
    completedAt: "2026-12-06T18:57:33.000Z",
    attempts: { financial: 2, market: 2, news: 2, risk: 2 },
    limitations: [
      "Only a sample of the annual report was indexed.",
      "financial research did not pass verification.",
    ],
    agentResults: {
      financial: {
        verified: false,
        status: "SUCCESS",
        analysis: null,
        limitations: [],
      },
      market: {
        verified: true,
        status: "SUCCESS",
        analysis: {
          company: "Infosys",
          marketPosition: "Global IT services leader [MARKET-CLAIM-1]",
          competitors: [{ name: "TCS", analysis: "Primary Indian IT peer" }],
          competitiveAdvantages: ["Digital transformation scale"],
          industryTrends: ["Cloud & AI adoption"],
          opportunities: ["GenAI enterprise deals"],
          challenges: ["Macro IT spending"],
          missingInformation: [],
          sources: ["https://www.infosys.com/investors.html"],
          summary: "Strong market position",
        },
        limitations: [],
      },
      news: {
        verified: false,
        status: "FAILED",
        analysis: { headline: "LEAKED REJECTED NEWS" },
        limitations: [],
      },
      risk: {
        verified: true,
        status: "SUCCESS",
        analysis: {
          company: "Infosys",
          overallRisk: "MEDIUM",
          risks: [],
          missingInformation: [],
          sources: [],
          summary: "Moderate risk",
        },
        limitations: [],
      },
    },
    verificationResults: {
      financial: {
        agent: "financial",
        verified: false,
        evidenceScore: 100,
        supportedClaims: [],
        failureType: null,
      },
      market: {
        agent: "market",
        verified: true,
        evidenceScore: 90,
        supportedClaims: [
          {
            claim: "Infosys leads in enterprise cloud services.",
            status: "SUPPORTED",
            evidenceIds: ["M1"],
            evidenceQuote: "enterprise cloud services",
          },
          {
            claim: "Contradicted claim should be excluded.",
            status: "CONTRADICTED",
          },
        ],
        failureType: null,
      },
      news: {
        agent: "news",
        verified: false,
        evidenceScore: 0,
        supportedClaims: [],
        failureType: "EXECUTION_FAILED",
      },
      risk: {
        agent: "risk",
        verified: true,
        evidenceScore: 80,
        supportedClaims: [
          {
            claim: "Currency fluctuation risk noted.",
            status: "SUPPORTED",
          },
        ],
        failureType: null,
      },
    },
    committeeMetadata: {
      verifiedAgents: ["market", "risk"],
      excludedAgents: ["financial", "news"],
      supportedClaimCount: 2,
      usedLLM: false,
      sampleReport: true,
      evidence: [
        {
          id: "MARKET-CLAIM-1",
          agent: "market",
          claim: "Infosys leads in enterprise cloud services.",
          evidenceQuote: "enterprise cloud services",
          sources: [
            {
              id: "MARKET-M1",
              title: "Infosys Annual Report",
              url: "https://www.infosys.com/investors.html",
              pageNumber: 12,
              reportYear: 2025,
            },
          ],
        },
        {
          id: "MARKET-CLAIM-1",
          agent: "market",
          claim: "Duplicate claim ID should be deduplicated.",
          sources: [],
        },
        {
          id: "FINANCIAL-CLAIM-1",
          agent: "financial",
          claim: "Rejected agent evidence must be excluded.",
          sources: [],
        },
      ],
    },
    finalReport: {
      company: "Infosys",
      verdict: "INSUFFICIENT DATA",
      executiveSummary:
        "Available verified evidence is insufficient. See [MARKET-CLAIM-1] and [UNKNOWN-CLAIM-99].",
      financialSummary: "Verified information is unavailable.",
      marketSummary: "[MARKET-CLAIM-1] Infosys leads in enterprise cloud services.",
      newsSummary: "Verified information is unavailable.",
      riskSummary: "Currency fluctuation risk noted.",
      bullCase: [],
      bearCase: [],
      keyReasons: ["Financial research did not pass verification."],
      limitations: [
        "Only a sample of the annual report was indexed.",
        "Educational investment research only. Not personalized financial advice.",
      ],
      sources: [
        "https://www.infosys.com/investors.html",
        "https://www.infosys.com/investors.html",
        "javascript:alert(1)",
      ],
      conclusion:
        "Additional reliable evidence is required before reaching an investment decision.",
    },
    ...overrides,
  };
}

test("1-8: normalizeResearchReport normalizes API response, hides rejected analysis, preserves score 100 unverified, and handles missing scores", () => {
  const report = normalizeResearchReport(createSampleResearch());

  assert.equal(report.company, "Infosys");
  assert.equal(report.officialDomain, "infosys.com");
  assert.equal(report.executionStatus, "FINISHED");
  assert.equal(report.researchStatus, "PARTIAL");
  assert.equal(report.committeeStatus, "INSUFFICIENT_DATA");
  assert.equal(report.verdict, "INSUFFICIENT DATA");
  assert.equal(report.verifiedAgentCount, 2);
  assert.equal(report.supportedClaimCount, 2);
  assert.equal(report.usedLLM, false);
  assert.equal(report.sampleReport, true);

  const financial = report.agents.find((a) => a.agent === "financial");
  assert.equal(financial.verified, false);
  assert.equal(financial.evidenceScore, 100);
  assert.equal(financial.analysis, null);

  const news = report.agents.find((a) => a.agent === "news");
  assert.equal(news.verified, false);
  assert.equal(news.analysis, null);
  assert.equal(news.evidenceScore, null);

  const market = report.agents.find((a) => a.agent === "market");
  assert.equal(market.verified, true);
  assert.equal(market.supportedClaims.length, 1);

  assert.equal(report.evidence.length, 1);
  assert.equal(report.evidence[0].id, "MARKET-CLAIM-1");

  assert.deepEqual(report.sources, [
    "https://www.infosys.com/investors.html",
    "javascript:alert(1)",
  ]);
});

test("2-3: handles missing finalReport and missing verification/analysis without inventing values", () => {
  const report = normalizeResearchReport({
    _id: "abc",
    company: "TestCo",
    executionStatus: "FINISHED",
    finalReport: null,
    agentResults: {},
    verificationResults: {},
  });

  assert.equal(report.hasFinalReport, false);
  assert.equal(report.verdict, "UNAVAILABLE");
  assert.equal(report.supportedClaimCount, null);
  assert.equal(report.durationMs, null);
  assert.equal(report.usedLLM, null);
  assert.equal(report.agents.every((a) => a.evidenceScore === null), true);
  assert.equal(report.agents.every((a) => a.analysis === null), true);
});

test("9-11: reportFormatters formats duration, date, and gives INSUFFICIENT DATA warning styling", () => {
  assert.equal(formatDuration(93655), "1m 34s");
  assert.equal(formatDuration(null), "Unavailable");
  assert.equal(formatReportDate(null), "Unavailable");
  assert.notEqual(formatReportDate("2026-12-06T18:57:33.000Z"), "Unavailable");

  assert.equal(getVerdictStyle("INVEST"), "positive");
  assert.equal(getVerdictStyle("HOLD"), "neutral");
  assert.equal(getVerdictStyle("AVOID"), "negative");
  assert.equal(getVerdictStyle("INSUFFICIENT DATA"), "warning");
  assert.equal(getVerdictStyle("UNAVAILABLE"), "unknown");
});

test("12-13: safeExternalUrl rejects javascript:, data:, file:, embedded credentials, and malformed URLs", () => {
  assert.equal(safeExternalUrl("https://www.infosys.com/report.pdf"), "https://www.infosys.com/report.pdf");
  assert.equal(safeExternalUrl("http://example.com/news"), "http://example.com/news");
  assert.equal(safeExternalUrl("javascript:alert(1)"), null);
  assert.equal(safeExternalUrl("data:text/html,<script>alert(1)</script>"), null);
  assert.equal(safeExternalUrl("file:///etc/passwd"), null);
  assert.equal(safeExternalUrl("https://user:pass@example.com"), null);
  assert.equal(safeExternalUrl("not a url"), null);
});

test("14-23: report components enforce safe citations, evidence filtering, limitations, print, no SSE on FINISHED, and no dangerouslySetInnerHTML", () => {
  const reportFiles = [
    "src/components/research/ResearchReport.jsx",
    "src/components/research/ReportHeader.jsx",
    "src/components/research/ReportMetrics.jsx",
    "src/components/research/ExecutiveSummary.jsx",
    "src/components/research/AgentVerification.jsx",
    "src/components/research/FinancialAnalysis.jsx",
    "src/components/research/MarketAnalysis.jsx",
    "src/components/research/NewsAnalysis.jsx",
    "src/components/research/RiskAnalysis.jsx",
    "src/components/research/BullBearCase.jsx",
    "src/components/research/EvidenceExplorer.jsx",
    "src/components/research/CitationText.jsx",
    "src/components/research/ReportSources.jsx",
    "src/components/research/ResearchLimitations.jsx",
  ];

  for (const rel of reportFiles) {
    const src = fs.readFileSync(path.join(frontendRoot, rel), "utf8");
    assert.equal(
      src.includes("dangerouslySetInnerHTML"),
      false,
      `${rel} must not use dangerouslySetInnerHTML`
    );
  }

  const headerSrc = fs.readFileSync(
    path.join(frontendRoot, "src/components/research/ReportHeader.jsx"),
    "utf8"
  );
  assert.match(headerSrc, /window\.print\(\)/);

  const citationSrc = fs.readFileSync(
    path.join(frontendRoot, "src/components/research/CitationText.jsx"),
    "utf8"
  );
  assert.match(citationSrc, /knownIds\.has\(match\[1\]\)/);

  const statusPageSrc = fs.readFileSync(
    path.join(frontendRoot, "src/pages/ResearchStatusPage.jsx"),
    "utf8"
  );
  assert.match(statusPageSrc, /<ResearchReport research=\{research\} \/>/);

  const useResearchSrc = fs.readFileSync(
    path.join(frontendRoot, "src/hooks/useResearch.js"),
    "utf8"
  );
  assert.match(useResearchSrc, /research\?\.executionStatus === "RUNNING"/);
});

test("24-27: normalizeBusinessScorecard preserves NVIDIA 79/100 provisional fixture, genuine 0 score, unavailable dimensions, and null legacy scorecards", () => {
  const nvidiaReport = normalizeResearchReport(
    createSampleResearch({
      company: "NVIDIA",
      finalReport: {
        verdict: "INSUFFICIENT DATA",
        verdictRationale: "Valuation multiples are unavailable in current snapshot.",
        businessScorecard: {
          score: 79,
          coverage: 85,
          status: "PARTIAL",
          stance: "STRONG",
          dimensions: [
            {
              key: "financial",
              label: "Financial Strength",
              weight: 35,
              score: 88,
              contribution: 30.8,
              rationale: "Data center growth [FIN-1]",
              claimIds: ["FIN-1"],
            },
            {
              key: "valuation",
              label: "Risk & Resilience",
              weight: 15,
              score: null,
              contribution: null,
              rationale: "",
              claimIds: [],
            },
          ],
        },
      },
    })
  );

  assert.equal(nvidiaReport.businessScorecard.score, 79);
  assert.equal(nvidiaReport.businessScorecard.coverage, 85);
  assert.equal(nvidiaReport.businessScorecard.status, "PARTIAL");
  assert.equal(nvidiaReport.businessScorecard.dimensions.length, 2);
  assert.equal(nvidiaReport.businessScorecard.dimensions[0].score, 88);
  assert.equal(nvidiaReport.businessScorecard.dimensions[0].contribution, 30.8);
  assert.equal(nvidiaReport.businessScorecard.dimensions[1].score, null);
  assert.equal(
    nvidiaReport.verdictRationale,
    "Valuation multiples are unavailable in current snapshot."
  );
  assert.equal(
    nvidiaReport.verdictReason,
    "Valuation multiples are unavailable in current snapshot."
  );

  const tcsWithheldReport = normalizeResearchReport(
    createSampleResearch({
      company: "TCS",
      finalReport: {
        verdict: "INSUFFICIENT DATA",
        businessAssessment: { outlook: "NEUTRAL", summary: "Mixed." },
        verdictReason: "Independently defensible valuation comparison is unavailable.",
        businessScorecard: { score: 59, coverage: 70, status: "PARTIAL", dimensions: [] },
      },
    })
  );
  assert.equal(tcsWithheldReport.businessOutlookLabel, "NEUTRAL");
  assert.equal(
    tcsWithheldReport.verdictReason,
    "Independently defensible valuation comparison is unavailable."
  );

  const zeroScoreReport = normalizeResearchReport(
    createSampleResearch({
      finalReport: {
        verdict: "AVOID",
        businessScorecard: {
          score: 0,
          coverage: 50,
          status: "PARTIAL",
          dimensions: [
            { key: "financial", label: "Financial Strength", weight: 50, score: 0, contribution: 0 },
          ],
        },
      },
    })
  );
  assert.equal(zeroScoreReport.businessScorecard.score, 0);
  assert.equal(zeroScoreReport.businessScorecard.dimensions[0].score, 0);

  const legacyReport = normalizeResearchReport(createSampleResearch());
  assert.equal(legacyReport.businessScorecard, null);

  const cssSrc = fs.readFileSync(
    path.join(frontendRoot, "src/styles/research-report.css"),
    "utf8"
  );
  assert.match(cssSrc, /\.report-opening-scored/);
  assert.match(cssSrc, /\.report-score-hero/);
  assert.match(cssSrc, /\.report-score-breakdown/);
  assert.match(cssSrc, /@media \(max-width: 900px\)/);
  assert.match(cssSrc, /@media print/);
});
