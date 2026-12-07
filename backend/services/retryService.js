import { runFinancialAgent } from "../agents/financialAgent.js";

import { runMarketAgent } from "../agents/marketAgent.js";

import { runNewsAgent } from "../agents/newsAgent.js";

import { runRiskAgent } from "../agents/riskAgent.js";

import { verifyAgentResult } from "./verificationService.js";

export const MAX_AGENT_ATTEMPTS = 2;

export const AGENT_NAMES = ["financial", "market", "news", "risk"];

const resultFields = {
  financial: "financialAnalysis",
  market: "marketAnalysis",
  news: "newsAnalysis",
  risk: "riskAnalysis",
};

// ==========================================
// AGENT EXECUTOR REGISTRY
// ==========================================

const agentExecutors = {
  financial: (state, options) =>
    runFinancialAgent(state.company, state.documentId, options),

  market: (state, options) =>
    runMarketAgent(state.company, state.documentId, options),

  news: (state, options) => runNewsAgent(state.company, options),

  risk: (state, options) =>
    runRiskAgent(state.company, state.documentId, options),
};

// ==========================================
// IDENTIFY FAILED AGENTS
// ==========================================

export function getFailedAgents(state) {
  return AGENT_NAMES.filter((agent) => {
    const status = state.agentStatus?.[agent];

    const verification = state.verificationResults?.[agent];

    const result = state[resultFields[agent]];

    return (
      !result ||
      !["SUCCESS", "PARTIAL"].includes(status) ||
      verification?.verified !== true
    );
  });
}

// ==========================================
// IDENTIFY RETRYABLE AGENTS
// ==========================================

export function getRetryableAgents(state) {
  return getFailedAgents(state).filter(
    (agent) => (state.attempts?.[agent] || 0) < MAX_AGENT_ATTEMPTS
  );
}

// ==========================================
// BUILD RETRY FEEDBACK
// ==========================================

export function buildTargetedFeedback(verification) {
  const rejectedClaims = (verification?.claims || []).filter(
    (claim) => claim.status !== "SUPPORTED"
  );

  return JSON.stringify({
    evidenceScore: verification?.evidenceScore ?? null,
    rejectedClaims: rejectedClaims.map((claim) => ({
      claim: claim.claim,
      status: claim.status,
      reason: claim.reason,
    })),
    issues: verification?.issues || [],
    instructions: [
      "Correct unsupported claims.",
      "Preserve valid evidence-backed facts.",
      "Remove claims that cannot be supported.",
      "Do not fabricate replacement evidence.",
    ],
  });
}

export function buildRetryFeedback(state, agent) {
  const verification = state.verificationResults?.[agent];

  const issues = verification?.issues || [];

  const issueText = issues
    .map(
      (issue) =>
        `[${issue.severity}] ` + `${issue.category}: ` + issue.description
    )
    .join("\n");

  const previousErrors = (state.errors || []).filter(
    (error) => error.agent === agent
  );

  const latestError = previousErrors.at(-1);

  return [
    "Previous research attempt did not pass.",

    `Previous evidence score: ${
      verification?.evidenceScore ?? "Unavailable"
    }`,

    verification?.feedback || "",

    issueText,

    latestError?.message ? `Previous error: ${latestError.message}` : "",

    buildTargetedFeedback(verification),
  ]
    .filter(Boolean)
    .join("\n")
    .slice(0, 12000);
}

// ==========================================
// CREATE FAILED VERIFICATION RESULT
// ==========================================

function createFailedVerification(agent, message, failureType) {
  return {
    agent,

    verified: false,

    evidenceScore: 0,

    claims: [],

    issues: [],

    feedback: message,

    summary: message,

    failureType,
  };
}

function safeProgress(onProgress, type, data = {}) {
  try {
    if (typeof onProgress === "function") {
      onProgress(type, data);
    }
  } catch (error) {
    console.error("[Retry Progress] Event failed:", error?.name || "UnknownError");
  }
}

// ==========================================
// EXECUTE SINGLE AGENT RETRY
// ==========================================

export async function retrySingleAgent(
  state,
  agent,
  executeAgent = agentExecutors[agent],
  onProgress
) {
  const previousAttempts = state.attempts?.[agent] || 0;

  if (previousAttempts >= MAX_AGENT_ATTEMPTS) {
    throw new Error(`${agent} reached maximum attempts`);
  }

  const attempt = previousAttempts + 1;

  const feedback = buildRetryFeedback(state, agent);

  console.log(`[Retry] ${agent} - Attempt ` + `${attempt}/${MAX_AGENT_ATTEMPTS}`);

  safeProgress(onProgress, "RETRY_STARTED", { agent, attempt });
  safeProgress(onProgress, "AGENT_STARTED", { agent, attempt });

  try {
    if (typeof executeAgent !== "function") {
      throw new Error(`Unknown agent executor: ${agent}`);
    }

    const prevVerification = state.verificationResults?.[agent];
    const previousSupportedClaims =
      !prevVerification?.hasGlobalIntegrityFailure
        ? (prevVerification?.claims || []).filter(
            (claim) => claim.status === "SUPPORTED"
          )
        : [];

    const result = await executeAgent(state, {
      attempt,
      feedback,
      researchDate: state.researchDate,
      financialSnapshot: state.financialSnapshot ?? null,
      previousSupportedClaims,
    });

    if (
      !result ||
      result.agent !== agent ||
      !result.analysis ||
      !["SUCCESS", "PARTIAL"].includes(result.status)
    ) {
      throw new Error("Agent returned an invalid result");
    }

    safeProgress(onProgress, "AGENT_COMPLETED", {
      agent,
      attempt,
      status: result.status,
    });

    return {
      agent,
      attempt,

      success: true,

      result,

      error: null,
    };
  } catch (error) {
    safeProgress(onProgress, "AGENT_FAILED", { agent, attempt });

    return {
      agent,
      attempt,

      success: false,

      result: null,

      error: error?.message || "Unknown agent execution error",
    };
  }
}

// ==========================================
// RETRY FAILED AGENTS CONCURRENTLY
// ==========================================

export async function retryFailedAgents(
  state,
  { executors = agentExecutors, onProgress } = {}
) {
  const retryableAgents = getRetryableAgents(state);

  console.log("[Retry] Selected agents:", retryableAgents);

  const outcomes = await Promise.allSettled(
    retryableAgents.map((agent) =>
      retrySingleAgent(state, agent, executors[agent], onProgress)
    )
  );

  const updates = {};
  const attempts = {};
  const agentStatus = {};
  const verificationResults = {};
  const agentLimitations = {};

  const errors = [];
  const retryHistory = [];

  for (let i = 0; i < outcomes.length; i++) {
    const agent = retryableAgents[i];

    const settled = outcomes[i];

    const outcome =
      settled.status === "fulfilled"
        ? settled.value
        : {
            agent,

            attempt: (state.attempts?.[agent] || 0) + 1,

            success: false,

            result: null,

            error: settled.reason?.message || "Retry execution failed",
          };

    const { attempt, success, result, error } = outcome;

    const priorVerification = state.verificationResults?.[agent];
    const priorResult = state[resultFields[agent]];
    const priorSupportedClaims =
      !priorVerification?.hasGlobalIntegrityFailure
        ? (priorVerification?.claims || []).filter(
            (claim) => claim.status === "SUPPORTED"
          )
        : [];

    attempts[agent] = attempt;

    updates[resultFields[agent]] = success ? result : null;

    agentStatus[agent] = success ? result.status : "FAILED";

    agentLimitations[agent] = success
      ? result.limitations || []
      : ["Agent execution failed."];

    // Invalidate previous verification
    // for the retried agent only, while preserving earlier validated claims + evidence.

    const nextVerification = createFailedVerification(
      agent,
      success ? "Awaiting reverification" : error,
      success ? "PENDING" : "EXECUTION_ERROR"
    );

    if (priorSupportedClaims.length > 0 && priorResult?.evidence) {
      nextVerification.preservedSupportedClaims = priorSupportedClaims;
      nextVerification.preservedEvidence = priorResult.evidence;
    }

    verificationResults[agent] = nextVerification;

    retryHistory.push({
      agent,
      attempt,

      stage: "EXECUTION",

      status: success ? "SUCCESS" : "FAILED",

      message: success ? "Agent returned a new result" : error,

      timestamp: new Date().toISOString(),
    });

    if (!success) {
      errors.push({
        node: "retry",

        agent,
        attempt,

        message: error,
      });
    }
  }

  return {
    ...updates,

    attempts,
    agentStatus,
    verificationResults,
    agentLimitations,

    retriedAgents: retryableAgents,

    retryHistory,
    errors,

    status: "RETRY_COMPLETED",
  };
}

// ==========================================
// REVERIFY ONLY RETRIED AGENTS
// ==========================================

export async function reverifyRetriedAgents(
  state,
  { verifier = verifyAgentResult, onProgress } = {}
) {
  const retriedAgents = state.retriedAgents || [];

  const verificationResults = {};

  const errors = [];
  const retryHistory = [];

  const outcomes = await Promise.allSettled(
    retriedAgents.map(async (agent) => {
      const attempt = state.attempts?.[agent] || 1;
      const result = state[resultFields[agent]];

      safeProgress(onProgress, "VERIFICATION_STARTED", { agent, attempt });

      if (!result || state.agentStatus[agent] === "FAILED") {
        safeProgress(onProgress, "VERIFICATION_FAILED", {
          agent,
          attempt,
          verified: false,
        });

        return createFailedVerification(
          agent,
          "No new analysis to verify.",
          "EXECUTION_ERROR"
        );
      }

      try {
        const verification = await verifier(result, {
          expectedCompany: state.company,

          researchDate:
            state.researchDate || new Date().toISOString().slice(0, 10),
        });

        if (
          !verification ||
          verification.agent !== agent ||
          typeof verification.verified !== "boolean" ||
          !Number.isFinite(verification.evidenceScore) ||
          verification.evidenceScore < 0 ||
          verification.evidenceScore > 100
        ) {
          throw new Error("Invalid verification response");
        }

        safeProgress(
          onProgress,
          verification.verified
            ? "VERIFICATION_PASSED"
            : "VERIFICATION_FAILED",
          {
            agent,
            attempt,
            verified: verification.verified,
            evidenceScore: verification.evidenceScore,
          }
        );

        return {
          ...verification,

          failureType: verification.verified ? null : "EVIDENCE_REJECTED",
        };
      } catch (error) {
        safeProgress(onProgress, "VERIFICATION_FAILED", {
          agent,
          attempt,
          verified: false,
        });

        throw error;
      }
    })
  );

  for (let i = 0; i < outcomes.length; i++) {
    const agent = retriedAgents[i];

    const outcome = outcomes[i];

    if (outcome.status === "fulfilled") {
      verificationResults[agent] = outcome.value;
    } else {
      const message = outcome.reason?.message || "Reverification failed";

      verificationResults[agent] = createFailedVerification(
        agent,
        message,
        "VERIFICATION_ERROR"
      );

      errors.push({
        node: "reverification",

        agent,

        attempt: state.attempts[agent],

        message,
      });
    }

    const priorPreservedClaims =
      state.verificationResults?.[agent]?.preservedSupportedClaims;
    const priorPreservedEvidence =
      state.verificationResults?.[agent]?.preservedEvidence;

    if (
      !verificationResults[agent].verified &&
      !verificationResults[agent].hasGlobalIntegrityFailure &&
      Array.isArray(priorPreservedClaims) &&
      priorPreservedClaims.length > 0 &&
      priorPreservedEvidence
    ) {
      verificationResults[agent].preservedSupportedClaims =
        priorPreservedClaims;
      verificationResults[agent].preservedEvidence = priorPreservedEvidence;
    }

    const verification = verificationResults[agent];

    retryHistory.push({
      agent,

      attempt: state.attempts[agent],

      stage: "VERIFICATION",

      status: verification.verified ? "VERIFIED" : "FAILED",

      failureType: verification.failureType || null,

      evidenceScore: verification.evidenceScore,

      timestamp: new Date().toISOString(),
    });

    console.log(
      `[Reverification] ${agent}: ` +
        `score=${verification.evidenceScore}, ` +
        `verified=${verification.verified}`
    );
  }

  const mergedState = {
    ...state,

    verificationResults: {
      ...state.verificationResults,

      ...verificationResults,
    },
  };

  return {
    verificationResults,

    failedAgents: getFailedAgents(mergedState),

    retriedAgents: [],

    retryHistory,

    errors,

    status: "REVERIFICATION_COMPLETED",
  };
}
