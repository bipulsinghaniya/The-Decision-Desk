import { buildEvidence, EVIDENCE_TYPES } from "./verificationService.js";

const AGENT_FIELDS = {
  financial: "financialAnalysis",
  market: "marketAnalysis",
  news: "newsAnalysis",
  risk: "riskAnalysis",
};

function normalizeText(value) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function isClaimSupportedByEvidence(claim, evidenceMap) {
  if (!claim || claim.status !== "SUPPORTED") {
    return null;
  }

  const ids = claim.evidenceIds || [];
  const quote = normalizeText(claim.evidenceQuote);

  if (
    !claim.claim?.trim() ||
    !quote ||
    ids.length === 0 ||
    !ids.every((id) => evidenceMap.has(id))
  ) {
    return null;
  }

  const matchingEvidence = ids
    .map((id) => evidenceMap.get(id))
    .filter((item) => {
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

    const seenClaimTexts = new Set();
    const usableClaims = [];

    const candidateClaims = verification?.claims || [];
    for (const claim of candidateClaims) {
      const matchingEvidence = isClaimSupportedByEvidence(
        claim,
        currentEvidenceMap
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

      for (const claim of verification.preservedSupportedClaims) {
        const matchingEvidence = isClaimSupportedByEvidence(
          claim,
          preservedMap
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
  };
}

export function evaluateBusinessEligibility(evidence) {
  const claims = evidence?.claims || [];
  const coveredAgents = new Set(claims.map((claim) => claim.agent));
  const verifiedAgents = evidence?.verifiedAgents || [];
  const eligible =
    (claims.length >= 4 && coveredAgents.size >= 2) ||
    (claims.length >= 3 &&
      verifiedAgents.includes("financial") &&
      verifiedAgents.includes("risk"));

  return {
    eligible,
    coveredAgents: [...coveredAgents],
    supportedClaimCount: claims.length,
    reasons: eligible
      ? []
      : ["Insufficient evidence coverage for a broad business assessment."],
  };
}

export function evaluateCommitteeEligibility(evidence) {
  return evaluateBusinessEligibility(evidence);
}
