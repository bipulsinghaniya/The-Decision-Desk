const AGENTS = ["financial", "market", "news", "risk"];

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function asText(value, fallback = "") {
  return typeof value === "string" ? value : fallback;
}

function normalizeAgent(research, agent, partiallyUsableSet) {
  const result = research.agentResults?.[agent] || {};
  const verification = research.verificationResults?.[agent];
  const hasVerification = Boolean(verification && typeof verification === "object");

  const status = asText(result.status, "UNKNOWN");
  const failureType = hasVerification ? verification.failureType || null : null;

  const isExecutionFailure =
    status === "FAILED" ||
    failureType === "EXECUTION_FAILED" ||
    failureType === "VERIFICATION_ERROR";

  const verified =
    hasVerification &&
    verification.verified === true &&
    !isExecutionFailure;

  const isScorePlaceholder =
    Boolean(failureType) && verification?.evidenceScore === 0;

  const score =
    hasVerification &&
    !isScorePlaceholder &&
    Number.isFinite(verification.evidenceScore)
      ? Math.max(0, Math.min(100, verification.evidenceScore))
      : null;

  const rawClaims = hasVerification
    ? asArray(verification.supportedClaims)
    : [];

  const supportedClaims = rawClaims.filter(
    (claim) =>
      claim &&
      typeof claim === "object" &&
      (!claim.status || claim.status === "SUPPORTED")
  );

  const partiallyUsable =
    !verified &&
    !isExecutionFailure &&
    (partiallyUsableSet.has(agent) || supportedClaims.length > 0);

  const verificationState = verified
    ? "VERIFIED"
    : partiallyUsable
      ? "PARTIALLY_USABLE"
      : "REJECTED";

  return {
    agent,
    verified,
    partiallyUsable,
    verificationState,
    evidenceScore: score,
    attempts: Number.isFinite(research.attempts?.[agent])
      ? research.attempts[agent]
      : null,
    status,
    failureType,
    analysis: verified ? result.analysis || null : null,
    limitations: asArray(result.limitations),
    supportedClaims: verified || partiallyUsable ? supportedClaims : [],
  };
}

function normalizeEvidence(rawEvidence, verifiedAgentSet) {
  const seenIds = new Set();
  const normalized = [];

  for (const item of asArray(rawEvidence)) {
    if (!item || typeof item !== "object") continue;
    if (typeof item.id !== "string" || !item.id.trim()) continue;
    if (!verifiedAgentSet.has(item.agent)) continue;
    if (item.status && item.status !== "SUPPORTED") continue;
    if (seenIds.has(item.id)) continue;

    seenIds.add(item.id);
    normalized.push({
      ...item,
      sources: asArray(item.sources),
    });
  }

  return normalized;
}

function asScore(value) {
  return typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 100
    ? value
    : null;
}

function normalizeBusinessAssessmentLabel(value) {
  const label = typeof value === "string" ? value : value?.outlook ?? value?.label;
  const normalized = asText(label).trim().toUpperCase();

  return ["POSITIVE", "NEUTRAL", "NEGATIVE", "FAVORABLE", "MIXED", "UNFAVORABLE"].includes(normalized)
    ? normalized
    : null;
}

function normalizeBusinessScorecard(value) {
  if (!value || typeof value !== "object") {
    return null;
  }

  const dimensions = asArray(value.dimensions)
    .filter((dim) => dim && typeof dim === "object")
    .map((dim, index) => ({
      id: asText(dim.id || dim.key, `dimension-${index}`),
      key: asText(dim.key || dim.id, `dimension-${index}`),
      label: asText(dim.label || dim.name, "Dimension"),
      weight: Number.isFinite(dim.weight) ? dim.weight : 0,
      score: asScore(dim.score),
      contribution: Number.isFinite(dim.contribution) ? dim.contribution : null,
      rationale: asText(dim.rationale),
      claimIds: asArray(dim.claimIds).filter(
        (id) => typeof id === "string" && id.trim()
      ),
    }));

  return {
    score: asScore(value.score),
    coverage:
      typeof value.coverage === "number" &&
      Number.isFinite(value.coverage) &&
      value.coverage >= 0 &&
      value.coverage <= 100
        ? value.coverage
        : 0,
    status: asText(value.status, "UNAVAILABLE"),
    stance: asText(value.stance),
    methodology: asText(value.methodology),
    dimensions,
  };
}

export function normalizeResearchReport(research) {
  if (!research || typeof research !== "object") {
    return null;
  }

  const hasFinalReport = Boolean(
    research.finalReport && typeof research.finalReport === "object"
  );
  const report = hasFinalReport ? research.finalReport : {};
  const metadata = research.committeeMetadata || {};
  const partiallyUsableSet = new Set(asArray(metadata.partiallyUsableAgents));
  const agents = AGENTS.map((agent) =>
    normalizeAgent(research, agent, partiallyUsableSet)
  );
  const eligibleEvidenceAgents = new Set(
    agents
      .filter((agent) => agent.verified || agent.partiallyUsable)
      .map((agent) => agent.agent)
  );

  const sources = [
    ...new Set(
      asArray(report.sources)
        .filter((src) => typeof src === "string" && src.trim())
        .map((src) => src.trim())
    ),
  ];

  const limitations = [
    ...new Set(
      [...asArray(research.limitations), ...asArray(report.limitations)].filter(
        (item) => typeof item === "string" && item.trim()
      )
    ),
  ];

  return {
    id: research._id || research.id || null,
    company: asText(research.company, "Unknown company"),
    officialDomain: asText(research.officialDomain),
    executionStatus: asText(research.executionStatus, "UNKNOWN"),
    researchStatus: asText(research.researchStatus, "UNKNOWN"),
    committeeStatus: asText(research.committeeStatus, "UNKNOWN"),
    hasFinalReport,
    verdict: hasFinalReport
      ? asText(report.verdict, "UNAVAILABLE")
      : "UNAVAILABLE",
    executiveSummary: asText(report.executiveSummary),
    financialSummary: asText(report.financialSummary),
    marketSummary: asText(report.marketSummary),
    newsSummary: asText(report.newsSummary),
    riskSummary: asText(report.riskSummary),
    bullCase: asArray(report.bullCase),
    bearCase: asArray(report.bearCase),
    keyReasons: asArray(report.keyReasons),
    limitations,
    sources,
    conclusion: asText(report.conclusion),
    agents,
    verifiedAgentCount: agents.filter((agent) => agent.verified).length,
    companyIdentity: research.companyIdentity || null,
    financialSnapshot: research.financialSnapshot || null,
    businessAssessment: report.businessAssessment || null,
    businessOutlookLabel: normalizeBusinessAssessmentLabel(report.businessAssessment),
    valuationAssessment: report.valuationAssessment || null,
    businessScorecard: normalizeBusinessScorecard(report.businessScorecard),
    verdictRationale: asText(report.verdictRationale || report.verdictReason).trim(),
    verdictReason: asText(report.verdictReason || report.verdictRationale).trim(),
    evidenceCoverage: report.evidenceCoverage || metadata.evidenceCoverage || null,
    supportedClaimCount: Number.isSafeInteger(metadata.supportedClaimCount)
      ? metadata.supportedClaimCount
      : null,
    evidence: normalizeEvidence(metadata.evidence, eligibleEvidenceAgents),
    usedLLM: typeof metadata.usedLLM === "boolean" ? metadata.usedLLM : null,
    sampleReport:
      metadata.sampleReport === true || research.documentInfo?.sample === true,
    durationMs: Number.isFinite(research.durationMs)
      ? research.durationMs
      : null,
    createdAt: research.createdAt || null,
    completedAt: research.completedAt || null,
  };
}
