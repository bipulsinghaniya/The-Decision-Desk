import { createLLM } from "../config/llm.js";
import { committeePrompt } from "../prompts/committeePrompt.js";
import {
  committeeSchema,
  upgradedCommitteeSchema,
} from "../schemas/researchSchema.js";
import { invokeLLM } from "../services/llmService.js";
import {
  buildCommitteeEvidence,
  evaluateBusinessEligibility,
} from "../services/committeeEvidenceService.js";
import {
  buildEligibleClaimIdsByDimension,
  computeBusinessScorecard,
  determineBusinessOutlook,
} from "../services/businessScorecard.js";
import {
  assessAvailableValuation,
  isQuoteStale,
} from "../services/valuationAssessmentService.js";

const DISCLAIMER =
  "Educational investment research only. Not personalized financial advice.";

function summarizeClaims(evidence, agent) {
  const claims = (evidence.claims || []).filter((item) => item.agent === agent);

  if (claims.length === 0) {
    return "Verified information is unavailable.";
  }

  return claims.map((item) => `[${item.id}] ${item.claim}`).join("\n");
}

export function determineResearchVerdict({
  businessOutlook,
  valuationStatus,
  investmentEligible,
  hasMaterialContradictions,
  hasUnacceptableRisk,
}) {
  if (
    !investmentEligible ||
    hasMaterialContradictions ||
    businessOutlook === "UNKNOWN" ||
    valuationStatus === "UNAVAILABLE"
  ) {
    return "INSUFFICIENT DATA";
  }

  if (businessOutlook === "NEGATIVE" || hasUnacceptableRisk === true) {
    return "AVOID";
  }

  if (businessOutlook === "POSITIVE" && valuationStatus === "ATTRACTIVE") {
    return "INVEST";
  }

  if (valuationStatus === "EXPENSIVE") {
    return "AVOID";
  }

  return "HOLD";
}

export function evaluateInvestmentEligibility({
  evidence,
  valuationAssessment,
  hasMaterialContradictions = false,
  hasUnacceptableRisk = false,
}) {
  const reasons = [];
  const passedGates = [];
  const failedGates = [];
  const coverage = evidence?.coverage || {};

  if ((coverage.financial || 0) === 0) {
    failedGates.push("financial_evidence");
    reasons.push("Material financial evidence is unavailable.");
  } else {
    passedGates.push("financial_evidence");
  }

  if ((coverage.risk || 0) === 0) {
    failedGates.push("risk_evidence");
    reasons.push("Material risk evidence is unavailable.");
  } else {
    passedGates.push("risk_evidence");
  }

  if ((evidence?.claims?.length || 0) < 4) {
    failedGates.push("claim_coverage");
    reasons.push("Insufficient supported claim coverage for an investment verdict.");
  } else {
    passedGates.push("claim_coverage");
  }

  if (!evidence?.financialSnapshot?.symbol) {
    failedGates.push("stock_identity");
    reasons.push("Resolved stock identity is unavailable for valuation.");
  } else {
    passedGates.push("stock_identity");
    if (isQuoteStale(evidence.financialSnapshot.quote?.priceAsOf)) {
      failedGates.push("quote_freshness");
      reasons.push("Market quote data is stale or missing quote timestamp.");
    } else {
      passedGates.push("quote_freshness");
    }
  }

  if (!valuationAssessment || valuationAssessment.status === "UNAVAILABLE") {
    failedGates.push("valuation_comparison");
    const specificGap = valuationAssessment?.limitations?.find((item) =>
      String(item).toLowerCase().includes("benchmark") ||
      String(item).toLowerCase().includes("multiple") ||
      String(item).toLowerCase().includes("peer")
    );
    reasons.push(
      specificGap ||
        "Independently defensible valuation comparison is unavailable."
    );
  } else {
    passedGates.push("valuation_comparison");
  }

  if (hasMaterialContradictions) {
    failedGates.push("contradiction_check");
    reasons.push("Unresolved material contradictions exist in the evidence.");
  } else {
    passedGates.push("contradiction_check");
  }

  return {
    eligible: reasons.length === 0,
    hasMaterialContradictions,
    hasUnacceptableRisk,
    passedGates,
    failedGates,
    reasons,
  };
}

function selectFallbackHighlights(claims = [], maxItems = 4) {
  const byAgent = new Map();
  for (const claim of claims) {
    if (!claim?.id || !claim?.claim) continue;
    if (!byAgent.has(claim.agent)) {
      byAgent.set(claim.agent, []);
    }
    byAgent.get(claim.agent).push(claim);
  }

  const selected = [];
  const seenIds = new Set();

  for (const list of byAgent.values()) {
    if (selected.length >= maxItems) break;
    const first = list[0];
    if (first && !seenIds.has(first.id)) {
      seenIds.add(first.id);
      selected.push(first);
    }
  }

  for (const claim of claims) {
    if (selected.length >= maxItems) break;
    if (claim?.id && !seenIds.has(claim.id)) {
      seenIds.add(claim.id);
      selected.push(claim);
    }
  }

  return selected;
}

export function createInsufficientDataReport(evidence, reasons = []) {
  const claims = evidence.claims || [];
  const coverage = claims.length
    ? claims.length >= 6
      ? "MODERATE"
      : "LIMITED"
    : "NONE";

  const highlights = selectFallbackHighlights(claims, 6);
  const executiveSummary =
    highlights.length > 0
      ? highlights.map((item) => `[${item.id}] ${item.claim}`).join("\n")
      : `No verified findings could be synthesized. ${reasons[0] || "Available evidence was insufficient."}`;

  const scorecard = computeBusinessScorecard({
    ratings: [],
    eligibleClaimIdsByDimension: buildEligibleClaimIdsByDimension(claims),
    integrityBlocked: Boolean(evidence.hasGlobalIntegrityFailure),
  });

  return {
    ...committeeSchema.parse({
      company: evidence.company,
      verdict: "INSUFFICIENT DATA",
      executiveSummary,
      financialSummary: summarizeClaims(evidence, "financial"),
      marketSummary: summarizeClaims(evidence, "market"),
      newsSummary: summarizeClaims(evidence, "news"),
      riskSummary: summarizeClaims(evidence, "risk"),
      bullCase: [],
      bearCase: [],
      keyReasons: reasons,
      limitations: [
        ...new Set([...(evidence.limitations || []), ...reasons, DISCLAIMER]),
      ],
      sources: evidence.sources || [],
      conclusion:
        highlights.length > 0
          ? "Verified findings are available, but a price-based investment verdict is withheld until required evidence and valuation benchmarks are available."
          : "Additional reliable evidence is required before reaching an investment decision.",
    }),
    businessAssessment: {
      outlook: "UNKNOWN",
      summary:
        claims.length > 0
          ? "Partial verified claims are available, but coverage is below broad business synthesis threshold."
          : "Insufficient verified evidence for business assessment.",
      strengths: [],
      weaknesses: [],
      supportingClaimIds: highlights.map((h) => h.id),
      limitations: reasons,
    },
    valuationAssessment: {
      status: "UNAVAILABLE",
      summary: "Valuation assessment unavailable.",
      methodology: "Insufficient evidence.",
      supportingClaimIds: [],
      limitations: reasons,
    },
    businessScorecard: scorecard,
    verdictRationale: reasons.join(" ") || "Insufficient verified evidence.",
    verdictReason: reasons.join(" ") || "Insufficient verified evidence.",
    evidenceCoverage: coverage,
  };
}

function validateCommitteeReport(response, evidence) {
  const hasUpgradedFields =
    response &&
    typeof response === "object" &&
    "businessAssessment" in response &&
    "valuationAssessment" in response;

  const parsed = hasUpgradedFields
    ? upgradedCommitteeSchema.parse(response)
    : {
        ...committeeSchema.parse(response),
        businessAssessment: {
          outlook: "UNKNOWN",
          summary: response.executiveSummary || "",
          strengths: [],
          weaknesses: [],
          supportingClaimIds: [],
          limitations: [],
        },
        valuationAssessment: {
          status: "UNAVAILABLE",
          summary: "Valuation assessment unavailable.",
          methodology: "Not supplied.",
          supportingClaimIds: [],
          limitations: [],
        },
        verdictRationale: response.conclusion || "",
        evidenceCoverage:
          (evidence.claims?.length || 0) >= 8 ? "STRONG" : "MODERATE",
      };

  if (
    parsed.company.trim().toLowerCase() !==
    evidence.company.trim().toLowerCase()
  ) {
    throw new Error("Committee company mismatch");
  }

  const allowedSources = new Set(evidence.sources);
  if (parsed.sources.some((source) => !allowedSources.has(source))) {
    throw new Error("Committee returned an unknown source");
  }

  const knownClaimIds = new Set(evidence.claims.map((claim) => claim.id));
  const reportText = [
    parsed.executiveSummary,
    parsed.financialSummary,
    parsed.marketSummary,
    parsed.newsSummary,
    parsed.riskSummary,
    ...parsed.bullCase,
    ...parsed.bearCase,
    ...parsed.keyReasons,
    parsed.conclusion,
  ].join("\n");

  const citedClaimIds = [
    ...reportText.matchAll(/\[([A-Z]+-CLAIM-\d+)\]/g),
  ].map((match) => match[1]);

  if (
    citedClaimIds.length === 0 ||
    citedClaimIds.some((id) => !knownClaimIds.has(id))
  ) {
    throw new Error("Committee claim citations are missing or invalid");
  }

  return parsed;
}

async function generateCommitteeReport(evidence) {
  const llm = createLLM({
    temperature: 0,
  });

  const structuredLLM = llm.withStructuredOutput(upgradedCommitteeSchema);
  const chain = committeePrompt.pipe(structuredLLM);

  return invokeLLM(
    chain,
    {
      company: evidence.company,
      researchDate:
        evidence.researchDate || new Date().toISOString().slice(0, 10),
      verifiedEvidence: JSON.stringify(evidence.claims, null, 2),
      limitations: evidence.limitations.join("\n"),
    },
    "Investment Committee Agent"
  );
}

export async function runCommitteeAgent(
  state,
  {
    generateReport = generateCommitteeReport,
    valuationBenchmark = null,
    benchmarkGapReason = null,
  } = {}
) {
  const evidence = buildCommitteeEvidence(state);
  const businessEligibility = evaluateBusinessEligibility(evidence);

  const metadata = {
    verifiedAgents: evidence.verifiedAgents,
    partiallyUsableAgents: evidence.partiallyUsableAgents,
    excludedAgents: evidence.excludedAgents,
    supportedClaimCount: evidence.claims.length,
    evidence: evidence.claims,
    sampleReport: evidence.sampleReport,
    coverageLevel: businessEligibility.coverageLevel,
    generatedAt: new Date().toISOString(),
  };

  if (!businessEligibility.eligible) {
    console.log(
      `[Committee] Coverage level=${businessEligibility.coverageLevel} (${evidence.claims.length} claims). Skipping broad Gemini synthesis.`
    );

    return {
      status: "INSUFFICIENT_DATA",
      usedLLM: false,
      report: createInsufficientDataReport(
        evidence,
        businessEligibility.reasons
      ),
      ...metadata,
    };
  }

  try {
    console.log("[Committee] Business synthesis eligible; generating report");

    const response = await generateReport(evidence);
    const validatedReport = validateCommitteeReport(response, evidence);

    const valuationAssessment = assessAvailableValuation(evidence, {
      benchmark: valuationBenchmark,
      benchmarkGapReason,
    });

    const investmentEligibility = evaluateInvestmentEligibility({
      evidence,
      valuationAssessment,
    });

    const eligibleClaimIdsByDimension = buildEligibleClaimIdsByDimension(
      evidence.claims
    );

    const businessScorecard = computeBusinessScorecard({
      ratings: validatedReport.dimensionRatings || [],
      eligibleClaimIdsByDimension,
      integrityBlocked: Boolean(evidence.hasGlobalIntegrityFailure),
    });

    const resolvedBusinessOutlook =
      validatedReport.businessAssessment.outlook !== "UNKNOWN"
        ? validatedReport.businessAssessment.outlook
        : businessScorecard.score !== null
          ? determineBusinessOutlook({
              score: businessScorecard.score,
              coverage: businessScorecard.coverage,
              hasGlobalIntegrityFailure: Boolean(evidence.hasGlobalIntegrityFailure),
            })
          : "UNKNOWN";

    const verdict = determineResearchVerdict({
      businessOutlook: resolvedBusinessOutlook,
      valuationStatus: valuationAssessment.status,
      investmentEligible: investmentEligibility.eligible,
      hasMaterialContradictions:
        investmentEligibility.hasMaterialContradictions,
      hasUnacceptableRisk: investmentEligibility.hasUnacceptableRisk,
    });

    const withholdingReasons = [...investmentEligibility.reasons];
    if (
      resolvedBusinessOutlook === "UNKNOWN" &&
      withholdingReasons.length === 0
    ) {
      withholdingReasons.push(
        "Business outlook could not be determined from verified evidence."
      );
    }

    const deterministicVerdictReason =
      verdict === "INSUFFICIENT DATA"
        ? withholdingReasons.join(" ") ||
          "Required verified evidence or valuation benchmarks are unavailable."
        : validatedReport.verdictRationale || validatedReport.conclusion || "";

    const eligibilityDiagnostics = {
      businessEligible: true,
      investmentEligible: investmentEligibility.eligible,
      passedGates: investmentEligibility.passedGates,
      failedGates: investmentEligibility.failedGates,
      reasons: withholdingReasons,
      businessOutlook: resolvedBusinessOutlook,
      valuationStatus: valuationAssessment.status,
      benchmarkPeerCount: valuationAssessment.benchmark?.peerCount || 0,
    };

    const limitations = [
      ...new Set([
        ...evidence.limitations,
        ...validatedReport.limitations,
        ...valuationAssessment.limitations,
        ...investmentEligibility.reasons,
        DISCLAIMER,
      ]),
    ];

    const deterministicConclusion =
      verdict === "INSUFFICIENT DATA"
        ? "Verified business research is available, but a price-based investment verdict is withheld because current valuation or required evidence eligibility is unavailable."
        : validatedReport.conclusion;

    const finalReport = {
      ...validatedReport,
      businessAssessment: {
        ...validatedReport.businessAssessment,
        outlook: resolvedBusinessOutlook,
      },
      verdict,
      verdictRationale: deterministicVerdictReason,
      verdictReason: deterministicVerdictReason,
      conclusion: deterministicConclusion,
      valuationAssessment,
      businessScorecard,
      limitations,
    };

    console.log("[Committee] Decision summary:", {
      businessOutlook: validatedReport.businessAssessment.outlook,
      valuationStatus: valuationAssessment.status,
      verdict,
      passedGates: eligibilityDiagnostics.passedGates,
      failedGates: eligibilityDiagnostics.failedGates,
    });

    return {
      status: "COMPLETED",
      usedLLM: true,
      report: finalReport,
      ...metadata,
      eligibilityDiagnostics,
      evidenceCoverage: validatedReport.evidenceCoverage,
    };
  } catch (error) {
    console.error(
      "[Committee] Report generation failed:",
      error?.name || "UnknownError"
    );

    return {
      status: "FAILED",
      usedLLM: true,
      report: createInsufficientDataReport(evidence, [
        "Committee report generation or validation failed.",
      ]),
      ...metadata,
    };
  }
}
