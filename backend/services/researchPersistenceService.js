const AGENTS = ["financial", "market", "news", "risk"];
const MAX_TEXT_LEN = 20000;
const MAX_CLAIMS_PER_AGENT = 50;

function truncateText(value, maxLen = MAX_TEXT_LEN) {
  if (typeof value !== "string") return value;
  return value.length > maxLen ? `${value.slice(0, maxLen)}...` : value;
}

function sanitizeAgentResult(result) {
  if (!result) {
    return null;
  }

  return {
    agent: result.agent,
    company: result.company,
    status: result.status,
    analysis: result.analysis,
    limitations: (result.limitations || []).slice(0, 25),
    generatedAt: result.generatedAt || null,
  };
}

function sanitizeVerification(result) {
  if (!result) {
    return null;
  }

  return {
    agent: result.agent,
    verified: result.verified === true,
    evidenceScore: result.evidenceScore ?? 0,
    claims: (result.claims || []).slice(0, MAX_CLAIMS_PER_AGENT).map((claim) => ({
      claim: truncateText(claim.claim, 1000),
      status: claim.status,
      evidenceIds: (claim.evidenceIds || []).slice(0, 20),
      evidenceQuote: truncateText(claim.evidenceQuote, 1000),
      reason: truncateText(claim.reason, 1000),
    })),
    issues: (result.issues || []).slice(0, 50),
    summary: truncateText(result.summary || "", 2000),
    failureType: result.failureType || null,
  };
}

function sanitizeCommitteeMetadata(metadata) {
  if (!metadata) return null;

  return {
    verifiedAgents: metadata.verifiedAgents || [],
    partiallyUsableAgents: metadata.partiallyUsableAgents || [],
    excludedAgents: metadata.excludedAgents || [],
    supportedClaimCount: metadata.supportedClaimCount ?? 0,
    evidenceCoverage: metadata.evidenceCoverage || null,
    usedLLM: Boolean(metadata.usedLLM),
    sampleReport: Boolean(metadata.sampleReport),
    generatedAt: metadata.generatedAt || null,
    evidence: (metadata.evidence || []).slice(0, 100).map((item) => ({
      id: item.id,
      agent: item.agent,
      claim: truncateText(item.claim, 1000),
      evidenceQuote: truncateText(item.evidenceQuote, 1000),
      sources: (item.sources || []).slice(0, 10),
    })),
  };
}

function sanitizeCompanyIdentity(identity) {
  if (!identity || typeof identity !== "object") return null;
  return {
    companyName: identity.companyName || null,
    officialDomain: identity.officialDomain || null,
    symbol: identity.symbol || null,
    exchange: identity.exchange || null,
    currency: identity.currency || null,
    status: identity.status || "NOT_FOUND",
  };
}

function sanitizeFinancialSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== "object" || !snapshot.symbol) {
    return null;
  }
  return {
    provider: snapshot.provider || "YAHOO_FINANCE",
    companyName: snapshot.companyName || null,
    symbol: snapshot.symbol,
    exchange: snapshot.exchange || null,
    currency: snapshot.currency || null,
    financialCurrency: snapshot.financialCurrency || null,
    fetchedAt: snapshot.fetchedAt || null,
    quote: snapshot.quote || null,
    valuation: snapshot.valuation || null,
    fundamentals: snapshot.fundamentals || null,
    reportingPeriods: snapshot.reportingPeriods || {},
    sources: (snapshot.sources || []).slice(0, 5),
    limitations: (snapshot.limitations || []).slice(0, 20),
  };
}

export function buildResearchSnapshot(state, durationMs) {
  const agentResults = {};
  const verificationResults = {};

  for (const agent of AGENTS) {
    agentResults[agent] = sanitizeAgentResult(state[`${agent}Analysis`]);
    verificationResults[agent] = sanitizeVerification(
      state.verificationResults?.[agent]
    );
  }

  const documentInfo = {
    documentId: state.documentId || null,
    sample: Boolean(
      state.documentInfo?.sample ||
        state.documentId?.includes("-sample-") ||
        state.maxChunks != null
    ),
    maxChunks: state.maxChunks ?? null,
  };

  const limitations = [
    ...new Set([
      ...(state.limitations || []),
      ...Object.values(state.agentLimitations || {}).flat(),
      ...(state.finalReport?.limitations || []),
    ]),
  ].slice(0, 100);

  return {
    executionStatus: "FINISHED",
    researchStatus: state.status || "FAILED",
    committeeStatus: state.committeeStatus || "FAILED",
    verdict: state.finalReport?.verdict || null,
    finalReport: state.finalReport || null,
    agentResults,
    verificationResults,
    attempts: state.attempts || {},
    companyIdentity: sanitizeCompanyIdentity(state.companyIdentity),
    financialSnapshot: sanitizeFinancialSnapshot(state.financialSnapshot),
    committeeMetadata: sanitizeCommitteeMetadata(state.committeeMetadata),
    documentInfo,
    limitations,
    failedAgents: state.failedAgents || [],
    durationMs,
    completedAt: new Date(),
    errorMessage: null,
  };
}
