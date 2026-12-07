import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DIMENSIONS,
  buildEligibleClaimIdsByDimension,
  computeBusinessScorecard,
  determineBusinessOutlook,
} from "../services/businessScorecard.js";
import { selectPrioritizedSampleChunks } from "../rag/ragService.js";
import { discoverStock } from "../services/stockDiscoveryService.js";
import { runCommitteeAgent } from "../agents/committeeAgent.js";
import { fetchValuationBenchmark } from "../services/valuationAssessmentService.js";

describe("Business Scorecard & TCS Regression (Offline)", () => {
  it("1. Scoring fixture: 80, 85, 75, 70, 70 produces 78/100 at 100% coverage", () => {
    const eligible = {
      financialHealth: ["FINANCIAL-CLAIM-1"],
      marketPosition: ["MARKET-CLAIM-1"],
      growthPotential: ["MARKET-CLAIM-2"],
      recentDevelopments: ["NEWS-CLAIM-1"],
      riskResilience: ["RISK-CLAIM-1"],
    };

    const full = computeBusinessScorecard({
      ratings: [
        { key: "financialHealth", score: 80, claimIds: ["FINANCIAL-CLAIM-1"], rationale: "Strong profitability" },
        { key: "marketPosition", score: 85, claimIds: ["MARKET-CLAIM-1"], rationale: "Leading position" },
        { key: "growthPotential", score: 75, claimIds: ["MARKET-CLAIM-2"], rationale: "Cloud demand" },
        { key: "recentDevelopments", score: 70, claimIds: ["NEWS-CLAIM-1"], rationale: "Recent deal wins" },
        { key: "riskResilience", score: 70, claimIds: ["RISK-CLAIM-1"], rationale: "Manageable risks" },
      ],
      eligibleClaimIdsByDimension: eligible,
    });

    assert.equal(full.version, "business-v2");
    assert.equal(full.score, 78);
    assert.equal(full.coverage, 100);
    assert.equal(full.status, "SCORED");
    assert.equal(full.stance, "FAVORABLE");

    // Saved TCS dimension inputs: Market Position 75 (25%), Recent Developments 70 (10%), Risk Resilience 45 (15%) -> 65/100 at 50% coverage, PARTIAL
    const tcsProvisional = computeBusinessScorecard({
      ratings: [
        { key: "marketPosition", score: 75, claimIds: ["MARKET-CLAIM-1"], rationale: "Leading IT provider" },
        { key: "recentDevelopments", score: 70, claimIds: ["NEWS-CLAIM-1"], rationale: "Deal wins" },
        { key: "riskResilience", score: 45, claimIds: ["RISK-CLAIM-1"], rationale: "Macro risks" },
      ],
      eligibleClaimIdsByDimension: eligible,
    });

    assert.equal(tcsProvisional.version, "business-v2");
    assert.equal(tcsProvisional.score, 65);
    assert.equal(tcsProvisional.coverage, 50);
    assert.equal(tcsProvisional.status, "PARTIAL");
    assert.equal(tcsProvisional.stance, "LIMITED_EVIDENCE");

    // With financial missing -> provisional 77/100 at 70% coverage and LIMITED_EVIDENCE
    const noFin = computeBusinessScorecard({
      ratings: [
        { key: "marketPosition", score: 85, claimIds: ["MARKET-CLAIM-1"], rationale: "Leading position" },
        { key: "growthPotential", score: 75, claimIds: ["MARKET-CLAIM-2"], rationale: "Cloud demand" },
        { key: "recentDevelopments", score: 70, claimIds: ["NEWS-CLAIM-1"], rationale: "Recent deal wins" },
        { key: "riskResilience", score: 70, claimIds: ["RISK-CLAIM-1"], rationale: "Manageable risks" },
      ],
      eligibleClaimIdsByDimension: eligible,
    });

    assert.equal(noFin.score, 77);
    assert.equal(noFin.coverage, 70);
    assert.equal(noFin.status, "PARTIAL");
    assert.equal(noFin.stance, "LIMITED_EVIDENCE");

    // Only Market (25%) and Risk (15%) -> no score, 40% coverage
    const lowCov = computeBusinessScorecard({
      ratings: [
        { key: "marketPosition", score: 85, claimIds: ["MARKET-CLAIM-1"], rationale: "Leading position" },
        { key: "riskResilience", score: 70, claimIds: ["RISK-CLAIM-1"], rationale: "Manageable risks" },
      ],
      eligibleClaimIdsByDimension: eligible,
    });

    assert.equal(lowCov.score, null);
    assert.equal(lowCov.coverage, 40);
    assert.equal(lowCov.status, "UNAVAILABLE");
    assert.equal(lowCov.stance, "LIMITED_EVIDENCE");

    // Globally blocked -> no score, 0% coverage
    const blocked = computeBusinessScorecard({
      ratings: [
        { key: "financialHealth", score: 80, claimIds: ["FINANCIAL-CLAIM-1"], rationale: "Strong profitability" },
      ],
      eligibleClaimIdsByDimension: eligible,
      integrityBlocked: true,
    });

    assert.equal(blocked.score, null);
    assert.equal(blocked.coverage, 0);
    assert.equal(blocked.status, "UNAVAILABLE");
  });

  it("2. Rejects duplicate dimensions, out-of-range scores, unknown/irrelevant citations, and preserves genuine zero", () => {
    const eligible = buildEligibleClaimIdsByDimension([
      { id: "FINANCIAL-CLAIM-1", agent: "financial" },
      { id: "MARKET-CLAIM-1", agent: "market" },
      { id: "RISK-CLAIM-1", agent: "risk" },
    ]);

    const res = computeBusinessScorecard({
      ratings: [
        // Irrelevant claim ID (RISK claim cited for financialHealth)
        { key: "financialHealth", score: 80, claimIds: ["RISK-CLAIM-1"], rationale: "Wrong agent claim" },
        // Duplicate dimension
        { key: "marketPosition", score: 90, claimIds: ["MARKET-CLAIM-1"], rationale: "First" },
        { key: "marketPosition", score: 50, claimIds: ["MARKET-CLAIM-1"], rationale: "Duplicate" },
        // Out of range
        { key: "growthPotential", score: 105, claimIds: ["MARKET-CLAIM-1"], rationale: "Too high" },
        // Genuine 0 score
        { key: "riskResilience", score: 0, claimIds: ["RISK-CLAIM-1"], rationale: "Severe unmitigated risks" },
      ],
      eligibleClaimIdsByDimension: eligible,
    });

    const fin = res.dimensions.find((d) => d.key === "financialHealth");
    const mkt = res.dimensions.find((d) => d.key === "marketPosition");
    const grw = res.dimensions.find((d) => d.key === "growthPotential");
    const rsk = res.dimensions.find((d) => d.key === "riskResilience");

    assert.equal(fin.score, null);
    assert.equal(mkt.score, null);
    assert.equal(grw.score, null);
    assert.equal(rsk.score, 0);
    assert.equal(rsk.contribution, 0);
    assert.equal(res.coverage, 15);
    assert.equal(DIMENSIONS.reduce((s, d) => s + d.weight, 0), 100);
  });

  it("3. TCS stock discovery groups same Indian issuer (NSE > BSE) and excludes unrelated issuers", async () => {
    const res = await discoverStock("TCS", {
      officialDomain: "tcs.com",
      provider: {
        async search() {
          return {
            quotes: [
              { symbol: "TCS.NS", quoteType: "EQUITY", longname: "Tata Consultancy Services Limited", exchange: "NSI", exchDisp: "NSE" },
              { symbol: "TCS.HA", quoteType: "EQUITY", longname: "Axon Enterprise Inc", exchange: "HAN", exchDisp: "Hanover" },
              { symbol: "TCS.TO", quoteType: "EQUITY", longname: "Tecsys Inc.", exchange: "TOR", exchDisp: "Toronto" },
              { symbol: "TCS.BO", quoteType: "EQUITY", longname: "Tata Consultancy Services Limited", exchange: "BSE", exchDisp: "Bombay" },
            ],
          };
        },
      },
    });

    assert.equal(res.status, "RESOLVED");
    assert.equal(res.stock.symbol, "TCS.NS");
    assert.equal(res.candidates.some((c) => c.symbol === "TCS.HA"), false);
  });

  it("4. Committee strips contradictory HOLD conclusion when verdict is INSUFFICIENT DATA", async () => {
    const state = {
      company: "TCS",
      researchDate: "2026-12-07",
      agentStatus: { market: "SUCCESS", news: "SUCCESS", risk: "SUCCESS" },
      marketAnalysis: {
        agent: "market",
        company: "TCS",
        status: "SUCCESS",
        evidence: { annualReport: [], web: [{ url: "https://tcs.com/m", content: "Strong IT services market position." }] },
      },
      newsAnalysis: {
        agent: "news",
        company: "TCS",
        status: "SUCCESS",
        evidence: { annualReport: [], web: [{ url: "https://tcs.com/n", content: "Recent large deal announced." }] },
      },
      riskAnalysis: {
        agent: "risk",
        company: "TCS",
        status: "SUCCESS",
        evidence: {
          annualReport: [],
          web: [
            { url: "https://tcs.com/r1", content: "Macro IT spending risk." },
            { url: "https://tcs.com/r2", content: "Talent attrition risk." },
          ],
        },
      },
      verificationResults: {
        market: {
          agent: "market",
          verified: true,
          evidenceScore: 100,
          claims: [{ claim: "Strong IT services market position.", status: "SUPPORTED", evidenceIds: ["WEB-1"], evidenceQuote: "Strong IT services market position." }],
        },
        news: {
          agent: "news",
          verified: true,
          evidenceScore: 100,
          claims: [{ claim: "Recent large deal announced.", status: "SUPPORTED", evidenceIds: ["WEB-1"], evidenceQuote: "Recent large deal announced." }],
        },
        risk: {
          agent: "risk",
          verified: true,
          evidenceScore: 100,
          claims: [
            { claim: "Macro IT spending risk.", status: "SUPPORTED", evidenceIds: ["WEB-1"], evidenceQuote: "Macro IT spending risk." },
            { claim: "Talent attrition risk.", status: "SUPPORTED", evidenceIds: ["WEB-2"], evidenceQuote: "Talent attrition risk." },
          ],
        },
      },
    };

    const res = await runCommitteeAgent(state, {
      generateReport: async (evidence) => ({
        company: "TCS",
        verdict: "HOLD",
        executiveSummary: "[MARKET-CLAIM-1] Strong market position.",
        financialSummary: "Unavailable.",
        marketSummary: "[MARKET-CLAIM-1] Strong market position.",
        newsSummary: "[NEWS-CLAIM-1] Recent deal.",
        riskSummary: "[RISK-CLAIM-1] Macro risk.",
        bullCase: ["[MARKET-CLAIM-1] Market leader."],
        bearCase: ["[RISK-CLAIM-1] Macro headwind."],
        keyReasons: ["[MARKET-CLAIM-1] Market leader."],
        limitations: [],
        sources: evidence.sources,
        conclusion: "HOLD recommendation based on current market position.",
        businessAssessment: {
          outlook: "POSITIVE",
          summary: "Solid market position.",
          strengths: ["[MARKET-CLAIM-1]"],
          weaknesses: ["[RISK-CLAIM-1]"],
          supportingClaimIds: ["MARKET-CLAIM-1"],
          limitations: [],
        },
        valuationAssessment: {
          status: "UNAVAILABLE",
          summary: "Unavailable",
          methodology: "None",
          supportingClaimIds: [],
          limitations: [],
        },
        verdictRationale: "Valuation unavailable.",
        evidenceCoverage: "MODERATE",
        dimensionRatings: [
          { key: "marketPosition", score: 80, claimIds: ["MARKET-CLAIM-1"], rationale: "Leader" },
          { key: "riskResilience", score: 70, claimIds: ["RISK-CLAIM-1"], rationale: "Managed" },
        ],
      }),
    });

    assert.equal(res.status, "COMPLETED");
    assert.equal(res.report.verdict, "INSUFFICIENT DATA");
    assert.equal(res.report.conclusion.includes("HOLD"), false);
    assert.equal(res.report.businessScorecard.coverage, 40);
    assert.equal(res.report.businessScorecard.score, null);
  });

  it("5. fetchValuationBenchmark computes median trailingPE from valid peers and filters stale/invalid quotes", async () => {
    const nowMs = Date.parse("2026-12-07T06:00:00Z");
    const mockProvider = {
      recommendationsBySymbol: async () => ({
        recommendedSymbols: [
          { symbol: "INFY.NS", score: 0.9 },
          { symbol: "WIPRO.NS", score: 0.8 },
          { symbol: "STALE.NS", score: 0.7 },
          { symbol: "NEG.NS", score: 0.6 },
        ],
      }),
      quote: async (sym) => {
        if (sym === "INFY.NS") {
          return {
            symbol: "INFY.NS",
            longName: "Infosys Limited",
            exchange: "NSI",
            currency: "INR",
            trailingPE: 26,
            regularMarketTime: new Date("2026-12-06T10:00:00Z"),
          };
        }
        if (sym === "WIPRO.NS") {
          return {
            symbol: "WIPRO.NS",
            longName: "Wipro Limited",
            exchange: "NSI",
            currency: "INR",
            trailingPE: 22,
            regularMarketTime: new Date("2026-12-06T10:00:00Z"),
          };
        }
        if (sym === "STALE.NS") {
          return {
            symbol: "STALE.NS",
            currency: "INR",
            trailingPE: 40,
            regularMarketTime: new Date("2026-10-01T10:00:00Z"),
          };
        }
        return {
          symbol: "NEG.NS",
          currency: "INR",
          trailingPE: -5,
          regularMarketTime: new Date("2026-12-06T10:00:00Z"),
        };
      },
    };

    const { benchmark, gapReason } = await fetchValuationBenchmark(
      {
        symbol: "TCS.NS",
        currency: "INR",
        quote: { priceAsOf: "2026-12-06T10:00:00Z" },
        valuation: { trailingPE: 28 },
      },
      { provider: mockProvider, nowMs }
    );

    assert.equal(gapReason, null);
    assert.equal(benchmark.trailingPE, 24);
    assert.equal(benchmark.observations.length, 2);
    assert.equal(benchmark.observations[0].metric, "trailingPE");
    assert.equal(benchmark.observations[0].period, "TTM");
    assert.match(benchmark.observations[0].sourceUrl, /finance\.yahoo\.com/);
  });

  it("6. Evidence-complete fixture with valuation benchmark reaches INVEST / AVOID instead of unconditional INSUFFICIENT DATA", async () => {
    const baseEvidenceState = {
      company: "Acme Corp",
      financialSnapshot: {
        symbol: "ACME",
        currency: "USD",
        quote: { priceAsOf: new Date().toISOString() },
        valuation: { trailingPE: 16 },
        fundamentals: { revenueGrowth: 0.15, profitMargins: 0.18, freeCashflow: 1e9 },
      },
      agentStatus: { financial: "SUCCESS", market: "SUCCESS", news: "SUCCESS", risk: "SUCCESS" },
      financialAnalysis: {
        evidence: {
          annualReport: [],
          web: [{ url: "https://example.com/10k", content: "Revenue grew 15% YoY to $5B." }],
        },
      },
      marketAnalysis: {
        evidence: {
          annualReport: [],
          web: [{ url: "https://example.com/mkt", content: "Leading enterprise share." }],
        },
      },
      riskAnalysis: {
        evidence: {
          annualReport: [],
          web: [{ url: "https://example.com/risk", content: "Manageable customer concentration." }],
        },
      },
      newsAnalysis: {
        evidence: {
          annualReport: [],
          web: [{ url: "https://example.com/news", content: "New platform contract signed." }],
        },
      },
      verificationResults: {
        financial: {
          verified: true,
          claims: [
            { status: "SUPPORTED", claim: "Revenue grew 15% YoY to $5B.", evidenceIds: ["WEB-1"], evidenceQuote: "Revenue grew 15% YoY to $5B." },
          ],
        },
        market: {
          verified: true,
          claims: [
            { status: "SUPPORTED", claim: "Leading enterprise share.", evidenceIds: ["WEB-1"], evidenceQuote: "Leading enterprise share." },
          ],
        },
        risk: {
          verified: true,
          claims: [
            { status: "SUPPORTED", claim: "Manageable customer concentration.", evidenceIds: ["WEB-1"], evidenceQuote: "Manageable customer concentration." },
          ],
        },
        news: {
          verified: true,
          claims: [
            { status: "SUPPORTED", claim: "New platform contract signed.", evidenceIds: ["WEB-1"], evidenceQuote: "New platform contract signed." },
          ],
        },
      },
    };

    const makeLLMResponse = (outlook) => async () => ({
      company: "Acme Corp",
      verdict: "HOLD",
      executiveSummary: "Strong [FINANCIAL-CLAIM-1] and [MARKET-CLAIM-1].",
      financialSummary: "[FINANCIAL-CLAIM-1]",
      marketSummary: "[MARKET-CLAIM-1]",
      newsSummary: "[NEWS-CLAIM-1]",
      riskSummary: "[RISK-CLAIM-1]",
      bullCase: ["[FINANCIAL-CLAIM-1]"],
      bearCase: ["[RISK-CLAIM-1]"],
      keyReasons: ["[MARKET-CLAIM-1]"],
      limitations: [],
      sources: ["https://example.com/10k"],
      conclusion: "Complete evidence synthesis.",
      businessAssessment: {
        outlook,
        summary: "Summary",
        strengths: ["[MARKET-CLAIM-1]"],
        weaknesses: ["[RISK-CLAIM-1]"],
        supportingClaimIds: ["FINANCIAL-CLAIM-1", "MARKET-CLAIM-1"],
        limitations: [],
      },
      valuationAssessment: {
        status: "FAIR",
        summary: "Placeholder",
        methodology: "Peer median",
        supportingClaimIds: ["FINANCIAL-CLAIM-1"],
        limitations: [],
      },
      verdictRationale: "LLM boilerplate that should be overridden only when withheld.",
      evidenceCoverage: "STRONG",
      dimensionRatings: [
        { key: "financialHealth", score: 85, claimIds: ["FINANCIAL-CLAIM-1"], rationale: "Strong" },
        { key: "marketPosition", score: 85, claimIds: ["MARKET-CLAIM-1"], rationale: "Leader" },
        { key: "riskResilience", score: 85, claimIds: ["RISK-CLAIM-1"], rationale: "Low risk" },
      ],
    });

    // Attractive valuation (16 vs 25 peer = -36% discount) + POSITIVE outlook => INVEST
    const investRes = await runCommitteeAgent(baseEvidenceState, {
      generateReport: makeLLMResponse("POSITIVE"),
      valuationBenchmark: { trailingPE: 25, methodology: "Peer median" },
    });
    assert.equal(investRes.report.verdict, "INVEST");
    assert.equal(investRes.eligibilityDiagnostics.investmentEligible, true);

    // Complete evidence + NEGATIVE business outlook => AVOID
    const avoidRes = await runCommitteeAgent(baseEvidenceState, {
      generateReport: makeLLMResponse("NEGATIVE"),
      valuationBenchmark: { trailingPE: 25, methodology: "Peer median" },
    });
    assert.equal(avoidRes.report.verdict, "AVOID");

    // High business score (85/100) + missing valuation benchmark => INSUFFICIENT DATA with deterministic factual reason (no LLM boilerplate)
    const highScoreMissingValRes = await runCommitteeAgent(baseEvidenceState, {
      generateReport: makeLLMResponse("POSITIVE"),
      valuationBenchmark: null,
      benchmarkGapReason: "No comparable peer tickers were returned by Yahoo Finance.",
    });
    assert.equal(highScoreMissingValRes.report.businessScorecard.score, 85);
    assert.equal(highScoreMissingValRes.report.verdict, "INSUFFICIENT DATA");
    assert.equal(
      highScoreMissingValRes.report.verdictReason.includes("LLM boilerplate"),
      false
    );
    assert.match(
      highScoreMissingValRes.report.verdictReason,
      /No comparable peer tickers were returned by Yahoo Finance/
    );
  });

  it("7. Section 24 Scoring Fixtures A-H and prioritized RAG chunk sampling", () => {
    const eligible = buildEligibleClaimIdsByDimension([
      { id: "FINANCIAL-CLAIM-1", agent: "financial" },
      { id: "MARKET-CLAIM-1", agent: "market" },
      { id: "MARKET-CLAIM-2", agent: "market" },
      { id: "NEWS-CLAIM-1", agent: "news" },
      { id: "RISK-CLAIM-1", agent: "risk" },
    ]);

    // Fixture A: score 79, coverage 85% -> PARTIAL (provisional), POSITIVE
    const fixtureA = computeBusinessScorecard({
      ratings: [
        { key: "financialHealth", score: 80, claimIds: ["FINANCIAL-CLAIM-1"], rationale: "Strong margins" },
        { key: "marketPosition", score: 80, claimIds: ["MARKET-CLAIM-1"], rationale: "Leader" },
        { key: "growthPotential", score: 75, claimIds: ["MARKET-CLAIM-2"], rationale: "Steady" },
        { key: "recentDevelopments", score: 80, claimIds: ["NEWS-CLAIM-1"], rationale: "Positive contracts" },
      ],
      eligibleClaimIdsByDimension: eligible,
    });
    assert.equal(fixtureA.coverage, 85);
    assert.equal(fixtureA.score, 79);
    assert.equal(fixtureA.status, "PARTIAL");
    assert.equal(fixtureA.outlook, "POSITIVE");

    // Fixture B: score 59, coverage 70% -> PARTIAL (provisional), NEUTRAL
    const fixtureB = computeBusinessScorecard({
      ratings: [
        { key: "financialHealth", score: 59, claimIds: ["FINANCIAL-CLAIM-1"], rationale: "Mixed" },
        { key: "marketPosition", score: 59, claimIds: ["MARKET-CLAIM-1"], rationale: "Mixed" },
        { key: "riskResilience", score: 59, claimIds: ["RISK-CLAIM-1"], rationale: "Moderate" },
      ],
      eligibleClaimIdsByDimension: eligible,
    });
    assert.equal(fixtureB.coverage, 70);
    assert.equal(fixtureB.score, 59);
    assert.equal(fixtureB.status, "PARTIAL");
    assert.equal(fixtureB.outlook, "NEUTRAL");

    // Fixture C: score 35, coverage 80% -> PARTIAL (provisional), NEGATIVE
    const fixtureC = computeBusinessScorecard({
      ratings: [
        { key: "financialHealth", score: 35, claimIds: ["FINANCIAL-CLAIM-1"], rationale: "Weak" },
        { key: "marketPosition", score: 35, claimIds: ["MARKET-CLAIM-1"], rationale: "Weak" },
        { key: "recentDevelopments", score: 35, claimIds: ["NEWS-CLAIM-1"], rationale: "Headwinds" },
        { key: "riskResilience", score: 35, claimIds: ["RISK-CLAIM-1"], rationale: "Elevated" },
      ],
      eligibleClaimIdsByDimension: eligible,
    });
    assert.equal(fixtureC.coverage, 80);
    assert.equal(fixtureC.score, 35);
    assert.equal(fixtureC.status, "PARTIAL");
    assert.equal(fixtureC.outlook, "NEGATIVE");

    // Fixture D: coverage 50% -> PARTIAL (provisional)
    const fixtureD = computeBusinessScorecard({
      ratings: [
        { key: "financialHealth", score: 70, claimIds: ["FINANCIAL-CLAIM-1"], rationale: "Solid" },
        { key: "growthPotential", score: 70, claimIds: ["MARKET-CLAIM-2"], rationale: "Solid" },
      ],
      eligibleClaimIdsByDimension: eligible,
    });
    assert.equal(fixtureD.coverage, 50);
    assert.equal(fixtureD.status, "PARTIAL");

    // Fixture E: coverage 49% (or <50%) -> score null, LIMITED RESEARCH
    assert.equal(determineBusinessOutlook({ score: 80, coverage: 49 }), "LIMITED RESEARCH");
    const fixtureE = computeBusinessScorecard({
      ratings: [
        { key: "marketPosition", score: 80, claimIds: ["MARKET-CLAIM-1"], rationale: "Leader" },
        { key: "riskResilience", score: 70, claimIds: ["RISK-CLAIM-1"], rationale: "Low risk" },
      ],
      eligibleClaimIdsByDimension: eligible,
    });
    assert.equal(fixtureE.coverage, 40);
    assert.equal(fixtureE.score, null);
    assert.equal(fixtureE.outlook, "LIMITED RESEARCH");

    // Fixture F: coverage 100% -> SCORED (complete)
    const fixtureF = computeBusinessScorecard({
      ratings: [
        { key: "financialHealth", score: 80, claimIds: ["FINANCIAL-CLAIM-1"], rationale: "Strong" },
        { key: "marketPosition", score: 85, claimIds: ["MARKET-CLAIM-1"], rationale: "Strong" },
        { key: "growthPotential", score: 75, claimIds: ["MARKET-CLAIM-2"], rationale: "Strong" },
        { key: "recentDevelopments", score: 70, claimIds: ["NEWS-CLAIM-1"], rationale: "Strong" },
        { key: "riskResilience", score: 70, claimIds: ["RISK-CLAIM-1"], rationale: "Strong" },
      ],
      eligibleClaimIdsByDimension: eligible,
    });
    assert.equal(fixtureF.coverage, 100);
    assert.equal(fixtureF.status, "SCORED");

    // Fixture G: global evidence integrity failure -> score null
    const fixtureG = computeBusinessScorecard({
      ratings: [
        { key: "financialHealth", score: 90, claimIds: ["FINANCIAL-CLAIM-1"], rationale: "Strong" },
        { key: "marketPosition", score: 90, claimIds: ["MARKET-CLAIM-1"], rationale: "Strong" },
      ],
      eligibleClaimIdsByDimension: eligible,
      integrityBlocked: true,
    });
    assert.equal(fixtureG.score, null);
    assert.equal(fixtureG.status, "UNAVAILABLE");

    // Prioritized sampling selects financial statements and MD&A chunks while preserving budget
    const fakeChunks = Array.from({ length: 40 }, (_, i) => ({
      pageContent:
        i === 5
          ? "Consolidated Financial Statements: Income Statement and Balance Sheet"
          : i === 25
            ? "Management Discussion and Analysis of segment performance and revenue growth"
            : `General boilerplate corporate overview paragraph ${i}`,
      metadata: { chunkIndex: i },
    }));
    const sampled = selectPrioritizedSampleChunks(fakeChunks, 10);
    assert.equal(sampled.length, 10);
    assert.ok(sampled.some((c) => c.metadata.chunkIndex === 5));
    assert.ok(sampled.some((c) => c.metadata.chunkIndex === 25));
  });
});
