import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  normalizeNumber,
  resolveCompanyIdentity,
  buildFinancialSnapshot,
  createFinancialSnapshotLoader,
} from "../services/financialSnapshotService.js";
import { buildFinancialApiEvidence } from "../services/financialEvidenceService.js";
import {
  buildEvidence,
  verifyNumericValue,
  getUsableClaims,
  calculateEvidenceScore,
} from "../services/verificationService.js";
import { buildTargetedFeedback } from "../services/retryService.js";
import {
  buildCommitteeEvidence,
  evaluateBusinessEligibility,
} from "../services/committeeEvidenceService.js";
import {
  compareValuationMultiple,
  assessAvailableValuation,
  isQuoteStale,
} from "../services/valuationAssessmentService.js";
import {
  determineResearchVerdict,
  evaluateInvestmentEligibility,
  runCommitteeAgent,
} from "../agents/committeeAgent.js";
import { determineResearchStatus } from "../graph/nodes.js";

function makeSampleSnapshot(overrides = {}) {
  return {
    provider: "YAHOO_FINANCE",
    companyName: "NVIDIA Corporation",
    symbol: "NVDA",
    exchange: "NasdaqGS",
    currency: "USD",
    financialCurrency: "USD",
    fetchedAt: "2026-12-07T04:00:00.000Z",
    quote: {
      currentPrice: 138.81,
      previousClose: 150.57,
      marketCap: 3351845011456,
      changePercent: -7.81,
      volume: 345830899,
      fiftyTwoWeekHigh: 243.37,
      fiftyTwoWeekLow: 124.5,
      priceAsOf: new Date().toISOString(),
      marketState: "CLOSED",
    },
    valuation: {
      trailingPE: 14.91,
      forwardPE: 8.36,
      trailingEPS: 9.31,
      priceToBook: 12.55,
      enterpriseValue: 3286570893312,
      enterpriseToRevenue: 9.08,
      enterpriseToEbitda: 13.51,
      debtToEquity: 14.31,
    },
    fundamentals: {
      totalRevenue: 361808003072,
      netIncome: 226256994304,
      revenueGrowth: 1.032,
      earningsGrowth: 1.077,
      profitMargins: 0.62535,
      totalCash: 97731002368,
      totalDebt: 38148001792,
      operatingCashflow: 158862999552,
      freeCashflow: 99241377792,
      returnOnEquity: 1.17364,
    },
    reportingPeriods: {
      currentPrice: "2026-12-04T21:00:01.000Z",
      trailingPE: "2026-10-25T00:00:00.000Z",
      totalRevenue: "2026-10-25T00:00:00.000Z",
    },
    sources: [{ title: "Yahoo Finance", url: "https://finance.yahoo.com/quote/NVDA/" }],
    limitations: ["Provider data has not been independently verified."],
    ...overrides,
  };
}

describe("Research Intelligence Engine V2 (Offline)", () => {
  it("1-10. Financial snapshot preserves null vs zero, reuses single fetch in loader, and detects stale quotes", async () => {
    assert.equal(normalizeNumber(0), 0);
    assert.equal(normalizeNumber(null), null);
    assert.equal(normalizeNumber(undefined), null);
    assert.equal(normalizeNumber(Number.NaN), null);

    let fetchCount = 0;
    const loader = createFinancialSnapshotLoader(async (identity) => {
      fetchCount += 1;
      return makeSampleSnapshot({ symbol: identity.symbol });
    });

    const id = { symbol: "NVDA", exchange: "NMS" };
    const [s1, s2] = await Promise.all([loader(id), loader(id)]);
    assert.equal(fetchCount, 1);
    assert.equal(s1.symbol, "NVDA");
    assert.equal(s2.symbol, "NVDA");

    const nullLoader = await loader({ symbol: null });
    assert.equal(nullLoader, null);

    const ambig = await resolveCompanyIdentity("Infosys", "infosys.com", {
      discoverFn: async () => ({ status: "AMBIGUOUS", stock: null, candidates: [{ symbol: "INFY.NS" }] }),
    });
    assert.equal(ambig.status, "AMBIGUOUS");
    assert.equal(ambig.symbol, null);

    assert.equal(isQuoteStale("2020-01-01T00:00:00.000Z"), true);
    assert.equal(isQuoteStale(new Date().toISOString()), false);

    const built = buildFinancialSnapshot({ status: "UNAVAILABLE", data: null });
    assert.equal(built, null);
  });

  it("11-20. Financial API evidence merges into buildEvidence, verifyNumericValue checks exact/tolerance, and getUsableClaims filters integrity failures", () => {
    const snapshot = makeSampleSnapshot();
    const finEvidence = buildFinancialApiEvidence(snapshot);
    assert.ok(finEvidence.some((e) => e.evidenceId === "FINAPI-totalRevenue"));
    assert.ok(finEvidence.some((e) => e.evidenceId === "FINAPI-trailingPE" && e.unit === "RATIO" && e.currency === null));

    const merged = buildEvidence({
      evidence: {
        annualReport: [],
        web: [],
        financialApi: finEvidence,
      },
    });
    assert.equal(merged.length, finEvidence.length);
    assert.equal(merged[0].type, "FINANCIAL_API");

    assert.equal(verifyNumericValue({ claimedValue: 100, sourceValue: 100 }), true);
    assert.equal(verifyNumericValue({ claimedValue: 105, sourceValue: 100 }), false);
    assert.equal(
      verifyNumericValue({ claimedValue: 101, sourceValue: 100, relativeTolerance: 0.02 }),
      true
    );

    const claims = [
      { claim: "C1", status: "SUPPORTED", evidenceIds: ["FINAPI-totalRevenue"] },
      { claim: "C2", status: "UNSUPPORTED", evidenceIds: [] },
    ];
    assert.equal(calculateEvidenceScore(claims), 50);

    const usable = getUsableClaims({
      verification: { claims },
      hasGlobalIntegrityFailure: false,
      validateClaim: (c) => c.evidenceIds.length > 0,
    });
    assert.equal(usable.length, 1);

    const blockedByGlobal = getUsableClaims({
      verification: { claims },
      hasGlobalIntegrityFailure: true,
    });
    assert.equal(blockedByGlobal.length, 0);
  });

  it("21-26. Targeted feedback & partially usable agents preserve validated claims across retries", () => {
    const fb = JSON.parse(
      buildTargetedFeedback({
        evidenceScore: 50,
        claims: [
          { claim: "Valid", status: "SUPPORTED", reason: "OK" },
          { claim: "Bad", status: "UNSUPPORTED", reason: "No quote" },
        ],
        issues: [],
      })
    );
    assert.equal(fb.rejectedClaims.length, 1);
    assert.equal(fb.rejectedClaims[0].claim, "Bad");

    const state = {
      company: "NVIDIA",
      researchDate: "2026-12-07",
      financialSnapshot: makeSampleSnapshot(),
      agentStatus: { financial: "PARTIAL", market: "SUCCESS", news: "FAILED", risk: "SUCCESS" },
      financialAnalysis: {
        agent: "financial",
        company: "NVIDIA",
        status: "PARTIAL",
        evidence: { annualReport: [], web: [], financialApi: buildFinancialApiEvidence(makeSampleSnapshot()) },
      },
      marketAnalysis: {
        agent: "market",
        company: "NVIDIA",
        status: "SUCCESS",
        evidence: { annualReport: [], web: [{ url: "https://nvidia.com/m", content: "Strong GPU leadership." }] },
      },
      riskAnalysis: {
        agent: "risk",
        company: "NVIDIA",
        status: "SUCCESS",
        evidence: { annualReport: [], web: [{ url: "https://nvidia.com/r", content: "Export control risk." }] },
      },
      verificationResults: {
        financial: {
          agent: "financial",
          verified: false,
          evidenceScore: 50,
          hasGlobalIntegrityFailure: false,
          claims: [
            {
              claim: "NVIDIA totalRevenue was 361808003072 USD.",
              status: "SUPPORTED",
              evidenceIds: ["FINAPI-totalRevenue"],
              evidenceQuote: "361808003072",
            },
            {
              claim: "Unsupported claim",
              status: "UNSUPPORTED",
              evidenceIds: [],
              evidenceQuote: "",
            },
          ],
        },
        market: {
          agent: "market",
          verified: true,
          evidenceScore: 100,
          claims: [
            {
              claim: "NVIDIA has GPU leadership.",
              status: "SUPPORTED",
              evidenceIds: ["WEB-1"],
              evidenceQuote: "Strong GPU leadership.",
            },
          ],
        },
        news: {
          agent: "news",
          verified: false,
          evidenceScore: 0,
          hasGlobalIntegrityFailure: true,
          claims: [{ claim: "Wrong company", status: "SUPPORTED", evidenceIds: ["WEB-1"], evidenceQuote: "x" }],
        },
        risk: {
          agent: "risk",
          verified: true,
          evidenceScore: 100,
          claims: [
            {
              claim: "NVIDIA faces export control risk.",
              status: "SUPPORTED",
              evidenceIds: ["WEB-1"],
              evidenceQuote: "Export control risk.",
            },
          ],
        },
      },
    };

    const evidence = buildCommitteeEvidence(state);
    assert.deepEqual(evidence.verifiedAgents, ["market", "risk"]);
    assert.deepEqual(evidence.partiallyUsableAgents, ["financial"]);
    assert.deepEqual(evidence.excludedAgents, ["news"]);
    assert.equal(evidence.supportedClaimCount, 3);
  });

  it("27-40. Valuation, committee verdict policy, and research finalization statuses work independently", async () => {
    const snap = makeSampleSnapshot();
    const unavailVal = assessAvailableValuation({ financialSnapshot: snap, claims: [] });
    assert.equal(unavailVal.status, "UNAVAILABLE");

    const attrVal = assessAvailableValuation(
      { financialSnapshot: snap, claims: [{ id: "FINANCIAL-CLAIM-1", agent: "financial" }] },
      { benchmark: { trailingPE: 25, methodology: "Sector peer trailing P/E" } }
    );
    assert.equal(attrVal.status, "ATTRACTIVE");
    assert.ok(compareValuationMultiple({ companyMultiple: 14.91, benchmarkMultiple: 25 }).relativePremium < 0);

    // Positive business + unavailable valuation -> INSUFFICIENT DATA (never INVEST or HOLD)
    assert.equal(
      determineResearchVerdict({
        businessOutlook: "POSITIVE",
        valuationStatus: "UNAVAILABLE",
        investmentEligible: false,
        hasMaterialContradictions: false,
        hasUnacceptableRisk: false,
      }),
      "INSUFFICIENT DATA"
    );

    // Positive business + attractive valuation + eligible -> INVEST
    assert.equal(
      determineResearchVerdict({
        businessOutlook: "POSITIVE",
        valuationStatus: "ATTRACTIVE",
        investmentEligible: true,
        hasMaterialContradictions: false,
        hasUnacceptableRisk: false,
      }),
      "INVEST"
    );

    // Positive business + fair valuation + eligible -> HOLD
    assert.equal(
      determineResearchVerdict({
        businessOutlook: "POSITIVE",
        valuationStatus: "FAIR",
        investmentEligible: true,
        hasMaterialContradictions: false,
        hasUnacceptableRisk: false,
      }),
      "HOLD"
    );

    // Negative outlook or expensive -> AVOID
    assert.equal(
      determineResearchVerdict({
        businessOutlook: "POSITIVE",
        valuationStatus: "EXPENSIVE",
        investmentEligible: true,
        hasMaterialContradictions: false,
        hasUnacceptableRisk: false,
      }),
      "AVOID"
    );

    // Business synthesis succeeds with >=4 claims & >=2 agents, even if valuation unavailable -> committeeStatus COMPLETED + verdict INSUFFICIENT DATA
    const elig = evaluateBusinessEligibility({
      claims: [
        { agent: "financial" },
        { agent: "financial" },
        { agent: "market" },
        { agent: "risk" },
      ],
    });
    assert.equal(elig.eligible, true);

    const invElig = evaluateInvestmentEligibility({
      evidence: {
        claims: [{}, {}, {}, {}],
        coverage: { financial: 2, market: 1, risk: 1 },
        financialSnapshot: snap,
      },
      valuationAssessment: attrVal,
    });
    assert.equal(invElig.eligible, true);

    // Finalize status tests
    assert.equal(
      determineResearchStatus({ verifiedAgents: [], usableClaims: [], committeeStatus: "INSUFFICIENT_DATA" }),
      "FAILED"
    );
    assert.equal(
      determineResearchStatus({
        verifiedAgents: ["market", "risk"],
        usableClaims: [{ id: "C1" }],
        failedAgents: ["financial", "news"],
        committeeStatus: "COMPLETED",
      }),
      "PARTIAL"
    );
    assert.equal(
      determineResearchStatus({
        verifiedAgents: ["financial", "market", "news", "risk"],
        usableClaims: [{ id: "C1" }],
        failedAgents: [],
        committeeStatus: "COMPLETED",
      }),
      "COMPLETED"
    );
  });
});
