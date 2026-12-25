import { createLLM } from "../config/llm.js";

import { invokeLLM } from "./llmService.js";

import { verificationPrompt } from "../prompts/verificationPrompt.js";

import { verificationSchema } from "../schemas/verificationSchema.js";

import {
  financialSchema,
  marketSchema,
  newsSchema,
  riskSchema,
} from "../schemas/researchSchema.js";

const MIN_EVIDENCE_SCORE = 60;

export const EVIDENCE_TYPES = Object.freeze({
  ANNUAL_REPORT: "ANNUAL_REPORT",
  WEB: "WEB",
  FINANCIAL_API: "FINANCIAL_API",
});

const schemas = {
  financial: financialSchema,
  market: marketSchema,
  news: newsSchema,
  risk: riskSchema,
};

// ==========================================
// 1. NORMALIZE TEXT
// ==========================================

function normalizeText(value) {
  return String(value || "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function normalizeEvidenceId(id) {
  return String(id || "")
    .trim()
    .replace(/^\[+|\]+$/g, "")
    .trim()
    .toUpperCase();
}

// ==========================================
// 2. NORMALIZE URL
// ==========================================

function normalizeUrl(value) {
  try {
    const url = new URL(value);

    if (!["https:", "http:"].includes(url.protocol)) {
      return null;
    }

    url.hash = "";

    for (const key of [...url.searchParams.keys()]) {
      if (
        key.startsWith("utm_") ||
        key === "fbclid" ||
        key === "gclid"
      ) {
        url.searchParams.delete(key);
      }
    }

    url.searchParams.sort();

    return url.toString().replace(/\/$/, "");
  } catch {
    return null;
  }
}

// ==========================================
// 3. BUILD ORIGINAL EVIDENCE
// ==========================================

export function buildFinancialVerificationEvidence(result) {
  return (result?.evidence?.financialApi || []).map((source, index) => ({
    id: source.evidenceId || `FINAPI-${index + 1}`,
    type: EVIDENCE_TYPES.FINANCIAL_API,
    provider: source.provider || "YAHOO_FINANCE",
    title: source.title || `${source.metric || "Financial"} (${source.provider || "YAHOO_FINANCE"})`,
    url: source.url,
    metric: source.metric || null,
    value: source.value ?? null,
    unit: source.unit || null,
    currency: source.currency || null,
    period: source.period || null,
    content: source.content || "",
  }));
}

export function buildEvidence(result) {
  const annualReport = (result.evidence?.annualReport || []).map(
    (item, index) => ({
      id: `RAG-${index + 1}`,
      type: EVIDENCE_TYPES.ANNUAL_REPORT,
      title: item.title,
      url: item.url,
      pageNumber: item.pageNumber,
      reportYear: item.reportYear,
      content: item.content || "",
    })
  );

  const web = (result.evidence?.web || []).map((item, index) => ({
    id: `WEB-${index + 1}`,
    type: EVIDENCE_TYPES.WEB,
    title: item.title,
    url: item.url,
    content: item.content || "",
  }));

  const financialApi = buildFinancialVerificationEvidence(result);

  return [...annualReport, ...web, ...financialApi].filter(
    (item) =>
      typeof item.content === "string" &&
      item.content.trim() &&
      normalizeUrl(item.url)
  );
}

export function verifyNumericValue({
  claimedValue,
  sourceValue,
  absoluteTolerance = 0,
  relativeTolerance = 0,
}) {
  if (
    typeof claimedValue !== "number" ||
    typeof sourceValue !== "number" ||
    !Number.isFinite(claimedValue) ||
    !Number.isFinite(sourceValue)
  ) {
    return false;
  }

  const difference = Math.abs(claimedValue - sourceValue);
  const allowedDifference = Math.max(
    absoluteTolerance,
    Math.abs(sourceValue) * relativeTolerance
  );

  return difference <= allowedDifference;
}

export function getUsableClaims({
  verification,
  hasGlobalIntegrityFailure = false,
  validateClaim = () => true,
}) {
  if (!verification || hasGlobalIntegrityFailure) {
    return [];
  }

  return (verification.claims || []).filter(
    (claim) => claim.status === "SUPPORTED" && validateClaim(claim)
  );
}

// ==========================================
// 4. EXTRACT CITED URLS
// ==========================================

function extractUrls(value) {
  const matches =
    String(value || "").match(/https?:\/\/[^\s<>"\])]+/gi) || [];

  return matches
    .map((url) => url.replace(/[.,;]+$/, ""))
    .map(normalizeUrl)
    .filter(Boolean);
}

// ==========================================
// 5. VALIDATE ISO DATE
// ==========================================

function parseISODate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }

  const date = new Date(`${value}T00:00:00Z`);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  if (date.toISOString().slice(0, 10) !== value) {
    return null;
  }

  return date;
}

// ==========================================
// 6. RULE-BASED VERIFICATION
// ==========================================

export function runRuleBasedChecks(
  result,
  evidence,
  expectedCompany,
  researchDate
) {
  const issues = [];

  function addIssue(category, severity, description) {
    issues.push({
      category,
      severity,
      description,
    });
  }

  // Company consistency

  if (
    normalizeText(result.company) !== normalizeText(expectedCompany) ||
    normalizeText(result.analysis?.company) !== normalizeText(expectedCompany)
  ) {
    addIssue(
      "COMPANY",
      "HIGH",
      "Company name does not match the requested company."
    );
  }

  // Schema validation

  const schema = schemas[result.agent];

  if (!schema || !schema.safeParse(result.analysis).success) {
    addIssue("SCHEMA", "HIGH", "Agent analysis does not match its schema.");

    return issues;
  }

  // Evidence availability

  if (evidence.length === 0) {
    addIssue(
      "MISSING_INFORMATION",
      "HIGH",
      "No usable original evidence is available."
    );
  }

  // Citation validation

  const allowedUrls = new Set(evidence.map((item) => normalizeUrl(item.url)));

  const sourceFields = [
    ...(result.analysis.sources || []),
    ...(result.analysis.news || []).map((item) => item.source),
    ...(result.analysis.risks || []).map((item) => item.source),
  ];

  const citedUrls = [...new Set(sourceFields.flatMap(extractUrls))];

  if (citedUrls.length === 0) {
    addIssue(
      "SOURCE",
      "HIGH",
      "No explicit source URL found in citation fields."
    );
  }

  for (const url of citedUrls) {
    if (!allowedUrls.has(url)) {
      addIssue(
        "SOURCE",
        "HIGH",
        `Cited URL was not present in original evidence: ${url}`
      );
    }
  }

  // News date validation

  if (result.agent === "news") {
    const today = parseISODate(researchDate);

    if (!today) {
      throw new Error("Invalid research date");
    }

    const startDate = new Date(today);

    startDate.setUTCDate(startDate.getUTCDate() - 30);

    for (const item of result.analysis.news || []) {
      const date = parseISODate(item.date);

      if (!date) {
        addIssue(
          "DATE",
          "MEDIUM",
          `Missing or non-ISO news date: ${item.headline}`
        );

        continue;
      }

      if (date > today) {
        addIssue(
          "DATE",
          "HIGH",
          `Future publication date: ${item.headline}`
        );
      } else if (date < startDate) {
        addIssue(
          "DATE",
          "HIGH",
          `News is outside the 30-day window: ${item.headline}`
        );
      }
    }

    // Upcoming event validation

    for (const event of result.analysis.upcomingEvents || []) {
      const dates = event.match(/\b\d{4}-\d{2}-\d{2}\b/g) || [];

      for (const value of dates) {
        const date = parseISODate(value);

        if (date && date < today) {
          addIssue(
            "DATE",
            "HIGH",
            `Upcoming event is already in the past: ${event}`
          );
        }
      }
    }
  }

  return issues;
}

// ==========================================
// 7. VALIDATE LLM CLAIM EVIDENCE
// ==========================================

export function validateClaimEvidence(claims, evidence) {
  const evidenceMap = new Map(evidence.map((item) => [item.id, item]));
  const normalizedEvidenceMap = new Map(
    evidence.map((item) => [normalizeEvidenceId(item.id), item])
  );

  return claims.map((claim) => {
    if (claim.status !== "SUPPORTED") {
      return claim;
    }

    const resolvedIds = (claim.evidenceIds || [])
      .map((id) => {
        if (evidenceMap.has(id)) return id;
        const matched = normalizedEvidenceMap.get(normalizeEvidenceId(id));
        return matched ? matched.id : null;
      });

    const validIds =
      resolvedIds.length > 0 && resolvedIds.every((id) => Boolean(id));

    const quote = normalizeText(claim.evidenceQuote);

    const validQuote =
      validIds &&
      quote.length > 0 &&
      resolvedIds.some((id) => {
        const source = evidenceMap.get(id);
        if (!source) return false;
        if (normalizeText(source.content).includes(quote)) {
          return true;
        }
        if (
          source.type === EVIDENCE_TYPES.FINANCIAL_API &&
          typeof source.value === "number" &&
          Number.isFinite(source.value) &&
          quote.includes(normalizeText(String(source.value))) &&
          (!source.metric || quote.includes(normalizeText(source.metric)))
        ) {
          return true;
        }
        return false;
      });

    if (!validIds || !validQuote) {
      return {
        ...claim,
        status: "UNSUPPORTED",
        reason: "Verifier supplied an invalid evidence ID or quotation.",
      };
    }

    return {
      ...claim,
      evidenceIds: resolvedIds,
    };
  });
}

// ==========================================
// 8. CALCULATE EVIDENCE SCORE
// ==========================================

export function calculateEvidenceScore(claims) {
  if (claims.length === 0) {
    return 0;
  }

  const supported = claims.filter((claim) => claim.status === "SUPPORTED")
    .length;

  return Math.round((supported / claims.length) * 100);
}

// ==========================================
// 9. MAIN VERIFICATION FUNCTION
// ==========================================

export async function verifyAgentResult(
  result,
  {
    expectedCompany,
    researchDate = new Date().toISOString().slice(0, 10),
    assessClaims,
  } = {}
) {
  const agent = result.agent;

  console.log(`[Verification] Checking ${agent} agent`);

  const evidence = buildEvidence(result);

  const ruleIssues = runRuleBasedChecks(
    result,
    evidence,
    expectedCompany || result.company,
    researchDate
  );

  if (
    evidence.length === 0 ||
    !schemas[agent] ||
    !schemas[agent].safeParse(result.analysis).success
  ) {
    return {
      agent,
      verified: false,
      evidenceScore: 0,
      claims: [],
      issues: ruleIssues,
      feedback: "Collect usable evidence and provide a valid analysis.",
      summary: "Verification could not proceed.",
    };
  }

  const input = {
    company: expectedCompany || result.company,
    agent,
    researchDate,
    analysis: JSON.stringify(result.analysis),
    evidence: JSON.stringify(evidence),
  };

  let response;

  if (assessClaims) {
    response = await assessClaims(input);
  } else {
    const llm = createLLM({
      temperature: 0,
    });

    const structuredLLM = llm.withStructuredOutput(verificationSchema);

    const chain = verificationPrompt.pipe(structuredLLM);

    response = await invokeLLM(chain, input, `${agent} Verification`);
  }

  const assessment = verificationSchema.parse(response);

  if (
    assessment.agent !== agent ||
    normalizeText(assessment.company) !== normalizeText(input.company)
  ) {
    throw new Error("Verifier returned an incorrect agent or company");
  }

  const claims = validateClaimEvidence(assessment.claims, evidence);

  const evidenceScore = calculateEvidenceScore(claims);

  const issues = [...ruleIssues, ...assessment.issues];

  const hasGlobalHighSeverityIssue = issues.some(
    (issue) => issue.severity === "HIGH"
  );

  for (const claim of claims) {
    if (claim.status !== "SUPPORTED") {
      issues.push({
        category: "FACTUAL",
        severity: claim.status === "CONTRADICTED" ? "HIGH" : "MEDIUM",
        description: `${claim.claim}: ${claim.reason}`,
      });
    }
  }

  const hasGlobalIntegrityFailure = ruleIssues.some(
    (issue) =>
      issue.category === "COMPANY" ||
      issue.category === "SCHEMA" ||
      issue.category === "MISSING_INFORMATION"
  );

  const verified =
    evidenceScore >= MIN_EVIDENCE_SCORE &&
    !hasGlobalHighSeverityIssue &&
    !hasGlobalIntegrityFailure;

  const evidenceMap = new Map(evidence.map((item) => [item.id, item]));
  const supportedClaims = getUsableClaims({
    verification: { claims },
    hasGlobalIntegrityFailure,
    validateClaim: (claim) =>
      Array.isArray(claim.evidenceIds) &&
      claim.evidenceIds.length > 0 &&
      claim.evidenceIds.every((id) => evidenceMap.has(id)),
  });
  const rejectedClaims = claims.filter(
    (claim) => claim.status !== "SUPPORTED"
  );

  console.log(
    `[Verification] ${agent}: score=${evidenceScore}, verified=${verified}, usableClaims=${supportedClaims.length}`
  );

  return {
    agent,
    verified,
    evidenceScore,
    claims,
    supportedClaims,
    rejectedClaims,
    usableClaimCount: supportedClaims.length,
    hasGlobalIntegrityFailure,
    issues,
    feedback: [
      assessment.feedback,
      ...issues.map((issue) => issue.description),
    ]
      .filter(Boolean)
      .join("\n"),
    summary: assessment.summary,
    failureType: null,
  };
}
