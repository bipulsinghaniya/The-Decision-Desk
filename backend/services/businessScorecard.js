export const DIMENSIONS = [
  { key: "financialHealth", label: "Financial health", weight: 30, core: true },
  { key: "marketPosition", label: "Market position", weight: 25, core: true },
  { key: "growthPotential", label: "Growth potential", weight: 20, core: true },
  {
    key: "recentDevelopments",
    label: "Recent developments",
    weight: 10,
    core: false,
  },
  { key: "riskResilience", label: "Risk resilience", weight: 15, core: true },
];

export function buildEligibleClaimIdsByDimension(claims = []) {
  const map = {
    financialHealth: [],
    marketPosition: [],
    growthPotential: [],
    recentDevelopments: [],
    riskResilience: [],
  };

  for (const claim of claims) {
    if (!claim?.id) continue;
    if (claim.agent === "financial") {
      map.financialHealth.push(claim.id);
      map.growthPotential.push(claim.id);
    } else if (claim.agent === "market") {
      map.marketPosition.push(claim.id);
      map.growthPotential.push(claim.id);
    } else if (claim.agent === "news") {
      map.recentDevelopments.push(claim.id);
    } else if (claim.agent === "risk") {
      map.riskResilience.push(claim.id);
    }
  }

  return map;
}

export function determineBusinessOutlook({
  score,
  coverage,
  hasGlobalIntegrityFailure = false,
} = {}) {
  if (
    hasGlobalIntegrityFailure ||
    typeof score !== "number" ||
    !Number.isFinite(score) ||
    score < 0 ||
    score > 100 ||
    typeof coverage !== "number" ||
    !Number.isFinite(coverage) ||
    coverage < 50 ||
    coverage > 100
  ) {
    return "LIMITED RESEARCH";
  }

  if (score >= 70) {
    return "POSITIVE";
  }

  if (score >= 45) {
    return "NEUTRAL";
  }

  return "NEGATIVE";
}

export function getBusinessStanceLabel(outlook) {
  switch (outlook) {
    case "POSITIVE":
      return "Positive Outlook / Buy Watchlist";
    case "NEUTRAL":
      return "Neutral Outlook / Hold";
    case "NEGATIVE":
      return "Negative Outlook / Avoid";
    default:
      return "Partial Research";
  }
}

export function computeBusinessScorecard({
  ratings = [],
  eligibleClaimIdsByDimension = {},
  integrityBlocked = false,
} = {}) {
  const byKey = new Map();
  const duplicates = new Set();

  for (const rating of ratings) {
    if (!rating) continue;
    if (byKey.has(rating.key)) duplicates.add(rating.key);
    byKey.set(rating.key, rating);
  }

  const dimensions = DIMENSIONS.map(({ key, label, weight, core }) => {
    const rating = byKey.get(key);
    const allowed = new Set(eligibleClaimIdsByDimension[key] ?? []);
    const claimIds = Array.isArray(rating?.claimIds)
      ? [...new Set(rating.claimIds)]
      : [];
    const rationale =
      typeof rating?.rationale === "string" ? rating.rationale.trim() : "";
    const score = rating?.score;
    const valid =
      !integrityBlocked &&
      !duplicates.has(key) &&
      typeof score === "number" &&
      Number.isFinite(score) &&
      score >= 0 &&
      score <= 100 &&
      claimIds.length > 0 &&
      claimIds.every((id) => allowed.has(id)) &&
      rationale.length > 0;

    return {
      key,
      label,
      weight,
      core,
      score: valid ? score : null,
      claimIds: valid ? claimIds : [],
      rationale: valid ? rationale : null,
      contribution: valid ? (score * weight) / 100 : null,
    };
  });

  const scored = dimensions.filter((dimension) => dimension.score !== null);
  const coverage = scored.reduce((sum, dimension) => sum + dimension.weight, 0);
  const total = scored.reduce(
    (sum, dimension) => sum + dimension.contribution,
    0
  );
  const score =
    !integrityBlocked && coverage >= 50
      ? Math.round((total * 100) / coverage)
      : null;
  const status =
    score === null ? "UNAVAILABLE" : coverage < 100 ? "PARTIAL" : "SCORED";
  const outlook = determineBusinessOutlook({
    score,
    coverage,
    hasGlobalIntegrityFailure: integrityBlocked,
  });
  const stanceLabel = getBusinessStanceLabel(outlook);
  const stance =
    status !== "SCORED"
      ? "LIMITED_EVIDENCE"
      : score >= 70
        ? "FAVORABLE"
        : score >= 45
          ? "MIXED"
          : "UNFAVORABLE";

  return {
    version: "business-v2",
    dimensions,
    coverage,
    score,
    status,
    outlook,
    stanceLabel,
    stance,
  };
}
