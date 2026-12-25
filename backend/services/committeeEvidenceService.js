import { buildEvidence, EVIDENCE_TYPES } from "./verificationService.js";

const AGENT_FIELDS = {
  financial: "financialAnalysis",
  market: "marketAnalysis",
  news: "newsAnalysis",
  risk: "riskAnalysis",
};

function normalizeText(value) {
  return String(value ?? "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeEvidenceId(id) {
  return String(id ?? "")
    .trim()
    .replace(/^\[+|\]+$/g, "")
    .trim()
    .toUpperCase();
}

function isClaimSupportedByEvidence(claim, evidenceMap, normalizedEvidenceMap) {
  if (!claim || claim.status !== "SUPPORTED") {
    return null;
  }

  const rawIds = claim.evidenceIds || [];
  const resolvedItems = rawIds.map(
    (id) =>
      evidenceMap.get(id) ||
      normalizedEvidenceMap?.get(normalizeEvidenceId(id)) ||
      null
  );
  const quote = normalizeText(claim.evidenceQuote);

  if (
    !claim.claim?.trim() ||
    !quote ||
    resolvedItems.length === 0 ||
    resolvedItems.some((item) => !item)
  ) {
    return null;
  }

  const matchingEvidence = resolvedItems.filter((item) => {
    if (normalizeText(item.content).includes(quote)) {
      return true;
    }
    if (
      item.type === EVIDENCE_TYPES.FINANCIAL_API &&
      typeof item.value === "number" &&
      Number.isFinite(item.value) &&
      quote.includes(normalizeText(String(item.value))) &&
      (!item.metric || quote.includes(normalizeText(item.metric)))
    ) {
      return true;
    }
    return false;
  });

  if (matchingEvidence.length === 0) {
    return null;
  }

  return matchingEvidence;
}

export function buildCommitteeEvidence(state) {
  const verifiedAgents = [];
  const partiallyUsableAgents = [];
  const excludedAgents = [];
  const claims = [];
  const limitations = new Set(state.limitations || []);
  const coverage = {
    financial: 0,
    market: 0,
    news: 0,
    risk: 0,
  };

  for (const [agent, field] of Object.entries(AGENT_FIELDS)) {
    const result = state[field];
    const verification = state.verificationResults?.[agent];

    for (const limitation of state.agentLimitations?.[agent] || []) {
      limitations.add(`${agent}: ${limitation}`);
    }

    if (verification?.hasGlobalIntegrityFailure) {
      excludedAgents.push(agent);
      limitations.add(`${agent} research failed global integrity checks.`);
      continue;
    }

    const isFullyVerified =
      Boolean(result) &&
      ["SUCCESS", "PARTIAL"].includes(state.agentStatus?.[agent]) &&
      verification?.verified === true;

    const currentEvidence = result ? buildEvidence(result) : [];
    const currentEvidenceMap = new Map(currentEvidence.map((e) => [e.id, e]));
    const normalizedCurrentEvidenceMap = new Map(
      currentEvidence.map((e) => [normalizeEvidenceId(e.id), e])
    );

    const seenClaimTexts = new Set();
    const usableClaims = [];

    const candidateClaims = verification?.claims || [];
    for (const claim of candidateClaims) {
      const matchingEvidence = isClaimSupportedByEvidence(
        claim,
        currentEvidenceMap,
        normalizedCurrentEvidenceMap
      );
      if (!matchingEvidence) continue;

      const dedupeKey = normalizeText(claim.claim);
      if (seenClaimTexts.has(dedupeKey)) continue;
      seenClaimTexts.add(dedupeKey);

      usableClaims.push({
        id: `${agent.toUpperCase()}-CLAIM-${usableClaims.length + 1}`,
        agent,
        claim: claim.claim,
        evidenceQuote: claim.evidenceQuote,
        sources: matchingEvidence.map((item) => ({
          id: `${agent.toUpperCase()}-${item.id}`,
          title: item.title,
          url: item.url,
          pageNumber: item.pageNumber,
          reportYear: item.reportYear,
          type: item.type || null,
        })),
      });
    }

    // If retry failed or dropped valid earlier claims, include preserved validated claims + their original evidence.
    if (
      !isFullyVerified &&
      Array.isArray(verification?.preservedSupportedClaims) &&
      verification.preservedSupportedClaims.length > 0 &&
      verification.preservedEvidence
    ) {
      const preservedEvidence = buildEvidence({
        evidence: verification.preservedEvidence,
      });
      const preservedMap = new Map(preservedEvidence.map((e) => [e.id, e]));
      const normalizedPreservedMap = new Map(
        preservedEvidence.map((e) => [normalizeEvidenceId(e.id), e])
      );

      for (const claim of verification.preservedSupportedClaims) {
        const matchingEvidence = isClaimSupportedByEvidence(
          claim,
          preservedMap,
          normalizedPreservedMap
        );
        if (!matchingEvidence) continue;

        const dedupeKey = normalizeText(claim.claim);
        if (seenClaimTexts.has(dedupeKey)) continue;
        seenClaimTexts.add(dedupeKey);

        usableClaims.push({
          id: `${agent.toUpperCase()}-CLAIM-${usableClaims.length + 1}`,
          agent,
          claim: claim.claim,
          evidenceQuote: claim.evidenceQuote,
          sources: matchingEvidence.map((item) => ({
            id: `${agent.toUpperCase()}-${item.id}`,
            title: item.title,
            url: item.url,
            pageNumber: item.pageNumber,
            reportYear: item.reportYear,
            type: item.type || null,
          })),
        });
      }
    }

    if (usableClaims.length === 0) {
      excludedAgents.push(agent);
      limitations.add(
        isFullyVerified
          ? `${agent} has no usable supported claims.`
          : `${agent} research did not pass verification.`
      );
      continue;
    }

    if (isFullyVerified) {
      verifiedAgents.push(agent);
    } else {
      partiallyUsableAgents.push(agent);
      limitations.add(
        `${agent} did not pass full agent verification; only independently supported claims were retained.`
      );
    }

    coverage[agent] = usableClaims.length;
    claims.push(...usableClaims);
  }

  const sampleReport = Boolean(
    state.documentInfo?.sample ||
      state.documentId?.includes("-sample-") ||
      state.maxChunks != null
  );

  if (sampleReport) {
    limitations.add("Only a sample of the annual report was indexed.");
  }

  const sources = [
    ...new Set(
      claims.flatMap((claim) => claim.sources.map((source) => source.url))
    ),
  ];

  const diagnosticReasons = [];
  for (const err of state.errors || []) {
    if (err?.message) {
      diagnosticReasons.push(
        err.agent ? `${err.agent}: ${err.message}` : err.message
      );
    }
  }

  return {
    company: state.company,
    researchDate: state.researchDate,
    verifiedAgents,
    partiallyUsableAgents,
    excludedAgents,
    claims,
    sources,
    supportedClaimCount: claims.length,
    coverage,
    financialSnapshot: state.financialSnapshot || null,
    sampleReport,
    limitations: [...limitations],
    diagnosticReasons: [...new Set(diagnosticReasons)],
  };
}

export function evaluateBusinessEligibility(evidence) {
  const claims = evidence?.claims || [];
  const coveredAgents = new Set(claims.map((claim) => claim.agent));

  if (claims.length >= 3 && coveredAgents.size >= 2) {
    return {
      eligible: true,
      coverageLevel: "BROAD",
      coveredAgents: [...coveredAgents],
      supportedClaimCount: claims.length,
      reasons: [],
    };
  }

  if (claims.length >= 1) {
    return {
      eligible: false,
      coverageLevel: "PARTIAL",
      coveredAgents: [...coveredAgents],
      supportedClaimCount: claims.length,
      reasons: [
        "Partial verified research is available, but coverage is below broad business synthesis threshold (requires at least 3 supported claims across 2 agents).",
      ],
    };
  }

  const diagnosticReasons =
    evidence?.diagnosticReasons?.length > 0
      ? evidence.diagnosticReasons
      : evidence?.limitations?.length > 0
        ? evidence.limitations
        : ["No usable supported claims were verified from available sources."];

  return {
    eligible: false,
    coverageLevel: "NONE",
    coveredAgents: [],
    supportedClaimCount: 0,
    reasons: diagnosticReasons,
  };
}

export function evaluateCommitteeEligibility(evidence) {
  return evaluateBusinessEligibility(evidence);
}
