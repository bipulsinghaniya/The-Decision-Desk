import assert from "node:assert/strict";

import {
  MAX_AGENT_ATTEMPTS,
  AGENT_NAMES,
  getFailedAgents,
  getRetryableAgents,
  buildRetryFeedback,
  retryFailedAgents,
  reverifyRetriedAgents,
} from "../services/retryService.js";

import { routeAfterVerification } from "../graph/edges.js";

// ==========================================
// MOCK DATA
// ==========================================

function createAgentResult(agent) {
  return {
    agent,

    company: "Example Motors",

    status: "SUCCESS",

    analysis: {
      company: "Example Motors",

      summary: `${agent} research result`,
    },

    evidence: {
      annualReport: [],

      web: [],
    },

    limitations: [],
  };
}

function createVerification(agent, verified, score) {
  return {
    agent,

    verified,

    evidenceScore: score,

    claims: [],

    issues: [],

    feedback: verified ? "" : "Correct unsupported claims.",

    summary: "Mock verification",
  };
}

function createState() {
  return {
    company: "Example Motors",

    documentId: "mock-document",

    researchDate: "2026-12-06",

    financialAnalysis: createAgentResult("financial"),

    marketAnalysis: createAgentResult("market"),

    newsAnalysis: createAgentResult("news"),

    riskAnalysis: createAgentResult("risk"),

    agentStatus: {
      financial: "SUCCESS",
      market: "SUCCESS",
      news: "SUCCESS",
      risk: "SUCCESS",
    },

    attempts: {
      financial: 1,
      market: 1,
      news: 1,
      risk: 1,
    },

    verificationResults: {
      financial: createVerification("financial", false, 57),

      market: createVerification("market", true, 88),

      news: createVerification("news", false, 71),

      risk: createVerification("risk", true, 80),
    },

    failedAgents: ["financial", "news"],

    retriedAgents: [],

    retryHistory: [],

    agentLimitations: {},

    limitations: [],

    errors: [],
  };
}

// ==========================================
// SIMULATE STATE REDUCERS
// ==========================================

function mergeState(state, update) {
  return {
    ...state,
    ...update,

    attempts: {
      ...state.attempts,
      ...update.attempts,
    },

    agentStatus: {
      ...state.agentStatus,
      ...update.agentStatus,
    },

    verificationResults: {
      ...state.verificationResults,
      ...update.verificationResults,
    },

    agentLimitations: {
      ...state.agentLimitations,
      ...update.agentLimitations,
    },

    retryHistory: [...state.retryHistory, ...(update.retryHistory || [])],

    errors: [...state.errors, ...(update.errors || [])],
  };
}

function createExecutors(calledAgents = []) {
  return Object.fromEntries(
    AGENT_NAMES.map((agent) => [
      agent,

      async (state, options) => {
        calledAgents.push({
          agent,

          attempt: options.attempt,

          feedback: options.feedback,
        });

        return createAgentResult(agent);
      },
    ])
  );
}

// ==========================================
// TEST 1: FAILED AGENT SELECTION
// ==========================================

function testFailedAgentSelection() {
  const state = createState();

  assert.deepEqual(getFailedAgents(state), ["financial", "news"]);

  assert.deepEqual(getRetryableAgents(state), ["financial", "news"]);

  console.log("PASS: Failed agent selection");
}

// ==========================================
// TEST 2: MAXIMUM ATTEMPTS
// ==========================================

function testMaximumAttempts() {
  const state = createState();

  state.attempts.financial = 2;

  state.attempts.news = 2;

  assert.equal(MAX_AGENT_ATTEMPTS, 2);

  assert.deepEqual(getRetryableAgents(state), []);

  assert.equal(routeAfterVerification(state), "committee");

  console.log("PASS: Maximum attempts respected");
}

// ==========================================
// TEST 3: FEEDBACK GENERATION
// ==========================================

function testFeedback() {
  const state = createState();

  const feedback = buildRetryFeedback(state, "financial");

  assert.ok(feedback.includes("57"));

  assert.ok(feedback.includes("Correct unsupported claims"));

  console.log("PASS: Verification feedback preserved");
}

// ==========================================
// TEST 4: TARGETED RETRY
// ==========================================

async function testTargetedRetry() {
  const state = createState();

  const calls = [];

  const update = await retryFailedAgents(state, {
    executors: createExecutors(calls),
  });

  const nextState = mergeState(state, update);

  assert.deepEqual(
    calls.map((call) => call.agent).sort(),
    ["financial", "news"]
  );

  assert.ok(
    calls.every((call) => call.attempt === 2 && call.feedback.length > 0)
  );

  assert.deepEqual(nextState.attempts, {
    financial: 2,
    market: 1,
    news: 2,
    risk: 1,
  });

  assert.strictEqual(nextState.marketAnalysis, state.marketAnalysis);

  assert.strictEqual(nextState.riskAnalysis, state.riskAnalysis);

  assert.strictEqual(
    nextState.verificationResults.market,
    state.verificationResults.market
  );

  console.log("PASS: Only failed agents retried");
}

// ==========================================
// TEST 5: SELECTIVE REVERIFICATION
// ==========================================

async function testSelectiveReverification() {
  const state = createState();

  state.retriedAgents = ["financial", "news"];

  const calledAgents = [];

  const update = await reverifyRetriedAgents(state, {
    verifier: async (result) => {
      calledAgents.push(result.agent);

      return createVerification(
        result.agent,

        result.agent === "financial",

        result.agent === "financial" ? 90 : 70
      );
    },
  });

  const nextState = mergeState(state, update);

  assert.deepEqual(calledAgents.sort(), ["financial", "news"]);

  assert.deepEqual(getRetryableAgents(nextState), ["news"]);

  assert.equal(nextState.verificationResults.market.evidenceScore, 88);

  console.log("PASS: Only retried agents reverified");
}

// ==========================================
// TEST 6: EXECUTION FAILURE RECOVERY
// ==========================================

async function testExecutionFailure() {
  const state = createState();

  const update = await retryFailedAgents(state, {
    executors: {
      financial: async () => {
        throw new Error("Simulated API timeout");
      },

      news: async () => createAgentResult("news"),
    },
  });

  assert.equal(update.agentStatus.financial, "FAILED");

  assert.equal(update.financialAnalysis, null);

  assert.equal(update.attempts.financial, 2);

  assert.equal(update.agentStatus.news, "SUCCESS");

  assert.ok(
    update.errors.some(
      (error) =>
        error.agent === "financial" && error.message === "Simulated API timeout"
    )
  );

  console.log("PASS: Execution failure safely handled");
}

// ==========================================
// TEST 7: COMPLETE RETRY LOOP
// ==========================================

async function testCompleteRetryLoop() {
  let state = createState();

  let rounds = 0;

  const executions = [];

  const verifications = [];

  const executors = createExecutors(executions);

  while (routeAfterVerification(state) === "retry") {
    rounds++;

    assert.ok(rounds <= 1, "Retry loop exceeded allowed rounds");

    const retryUpdate = await retryFailedAgents(state, { executors });

    state = mergeState(state, retryUpdate);

    const verificationUpdate = await reverifyRetriedAgents(state, {
      verifier: async (result) => {
        const agent = result.agent;

        const attempt = state.attempts[agent];

        verifications.push({
          agent,
          attempt,
        });

        const verified = attempt === 2;

        return createVerification(agent, verified, verified ? 90 : 70);
      },
    });

    state = mergeState(state, verificationUpdate);
  }

  assert.equal(rounds, 1);

  assert.deepEqual(state.attempts, {
    financial: 2,
    market: 1,
    news: 2,
    risk: 1,
  });

  assert.deepEqual(getFailedAgents(state), []);

  assert.equal(executions.length, 2);

  assert.equal(verifications.length, 2);

  console.log("PASS: Complete targeted retry loop");
}

// ==========================================
// TEST 8: PERMANENT FAILURE
// ==========================================

async function testPermanentFailure() {
  let state = createState();

  state.attempts.financial = 1;

  state.attempts.news = 2;

  const update = await retryFailedAgents(state, {
    executors: {
      financial: async () => {
        throw new Error("Persistent API failure");
      },
    },
  });

  state = mergeState(state, update);

  let verifierCalls = 0;

  const verificationUpdate = await reverifyRetriedAgents(state, {
    verifier: async () => {
      verifierCalls++;

      throw new Error("Verifier must not run without analysis");
    },
  });

  state = mergeState(state, verificationUpdate);

  assert.equal(verifierCalls, 0);

  assert.equal(state.attempts.financial, 2);

  assert.deepEqual(getRetryableAgents(state), []);

  assert.equal(routeAfterVerification(state), "committee");

  assert.equal(state.verificationResults.market.verified, true);

  assert.equal(state.verificationResults.risk.verified, true);

  console.log("PASS: Permanent failure terminates safely");
}

// ==========================================
// TEST 9: VERIFICATION EXCEPTION
// ==========================================

async function testVerificationException() {
  const state = createState();

  state.retriedAgents = ["financial", "news"];

  const update = await reverifyRetriedAgents(state, {
    verifier: async (result) => {
      if (result.agent === "financial") {
        throw new Error("Simulated verifier timeout");
      }

      return createVerification("news", true, 90);
    },
  });

  assert.equal(update.verificationResults.financial.verified, false);

  assert.equal(
    update.verificationResults.financial.failureType,
    "VERIFICATION_ERROR"
  );

  assert.equal(update.verificationResults.news.verified, true);

  assert.ok(update.errors.length === 1);

  console.log("PASS: Verification exception safely handled");
}

// ==========================================
// TEST 10: STALE LIMITATION REMOVAL
// ==========================================

async function testStaleLimitations() {
  const state = createState();

  state.agentLimitations = {
    financial: ["Web evidence unavailable"],

    market: ["Sample annual report"],
  };

  const update = await retryFailedAgents(state, {
    executors: createExecutors(),
  });

  const nextState = mergeState(state, update);

  assert.deepEqual(nextState.agentLimitations.financial, []);

  assert.deepEqual(nextState.agentLimitations.market, [
    "Sample annual report",
  ]);

  console.log("PASS: Stale agent limitations removed");
}

// ==========================================
// RUN ALL TESTS
// ==========================================

async function runTests() {
  try {
    console.log("\nStarting Retry Tests...\n");

    testFailedAgentSelection();

    testMaximumAttempts();

    testFeedback();

    await testTargetedRetry();

    await testSelectiveReverification();

    await testExecutionFailure();

    await testCompleteRetryLoop();

    await testPermanentFailure();

    await testVerificationException();

    await testStaleLimitations();

    console.log("\nAll 10 Retry Tests Passed!");
  } catch (error) {
    console.error("Retry tests failed:", error.message);

    console.error(error.stack);

    process.exitCode = 1;
  }
}

runTests();
