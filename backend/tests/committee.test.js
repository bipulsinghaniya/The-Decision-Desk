import test from "node:test";
import assert from "node:assert/strict";
import { StateGraph, START, END } from "@langchain/langgraph";
import { ResearchState } from "../graph/state.js";
import { collectResultsNode, finalizeNode } from "../graph/nodes.js";
import { routeAfterVerification } from "../graph/edges.js";
import {
  retryFailedAgents,
  reverifyRetriedAgents,
} from "../services/retryService.js";
import { buildCommitteeEvidence } from "../services/committeeEvidenceService.js";
import { runCommitteeAgent } from "../agents/committeeAgent.js";

const agents = ["financial", "market", "news", "risk"];

function makeState(verifiedAgents = agents) {
  const state = {
    company: "Test Company",
    researchDate: "2026-12-06",
    documentId: "test-document",
    documentInfo: { sample: false },
    maxChunks: null,
    limitations: [],
    agentLimitations: {},
    agentStatus: {},
    verificationResults: {},
  };

  for (const agent of agents) {
    const url = `https://example.com/${agent}`;
    state[`${agent}Analysis`] = {
      agent,
      company: state.company,
      status: "SUCCESS",
      analysis: { summary: "Mock research" },
      evidence: {
        annualReport: [],
        web: [
          {
            evidenceId: 1,
            title: "Mock source",
            url,
            content: "The company reported stable operations.",
          },
        ],
      },
    };
    state.agentStatus[agent] = "SUCCESS";
    state.verificationResults[agent] = {
      agent,
      verified: verifiedAgents.includes(agent),
      evidenceScore: 100,
      claims: [
        {
          claim: "The company reported stable operations.",
          status: verifiedAgents.includes(agent) ? "SUPPORTED" : "UNSUPPORTED",
          evidenceIds: ["WEB-1"],
          evidenceQuote: "The company reported stable operations.",
          reason: "Mock supported claim",
        },
      ],
    };
  }

  return state;
}

function mockReport(evidence) {
  return {
    company: evidence.company,
    verdict: "HOLD",
    executiveSummary: "[FINANCIAL-CLAIM-1] Stable operations.",
    financialSummary: "[FINANCIAL-CLAIM-1] Stable operations.",
    marketSummary: "[MARKET-CLAIM-1] Stable operations.",
    newsSummary: "Limited verified information.",
    riskSummary: "[RISK-CLAIM-1] Stable operations.",
    bullCase: [],
    bearCase: [],
    keyReasons: [],
    limitations: [],
    sources: evidence.sources,
    conclusion: "Further research is required.",
  };
}

test("Only verified agents contribute evidence", () => {
  const state = makeState(["market"]);
  const evidence = buildCommitteeEvidence(state);

  assert.deepEqual(evidence.verifiedAgents, ["market"]);
  assert.equal(evidence.claims.length, 1);
  assert.equal(evidence.claims[0].agent, "market");
});

test("Unsupported claims are excluded", () => {
  const state = makeState();
  state.verificationResults.financial.claims[0].status = "UNSUPPORTED";
  const evidence = buildCommitteeEvidence(state);

  assert.ok(!evidence.verifiedAgents.includes("financial"));
});

test("Fabricated evidence quote is excluded", () => {
  const state = makeState();
  state.verificationResults.financial.claims[0].evidenceQuote =
    "Fabricated quote";
  const evidence = buildCommitteeEvidence(state);

  assert.ok(!evidence.verifiedAgents.includes("financial"));
});

test("Invalid evidence IDs are excluded", () => {
  const state = makeState();
  state.verificationResults.financial.claims[0].evidenceIds = ["WEB-999"];
  const evidence = buildCommitteeEvidence(state);

  assert.ok(!evidence.verifiedAgents.includes("financial"));
});

test("Score of 100 with verified=false is excluded", () => {
  const state = makeState(["market", "news", "risk"]);
  state.verificationResults.financial.evidenceScore = 100;
  state.verificationResults.financial.verified = false;

  const evidence = buildCommitteeEvidence(state);
  assert.ok(!evidence.verifiedAgents.includes("financial"));
  assert.ok(evidence.excludedAgents.includes("financial"));
});

test("Missing financial evidence still generates business report while withholding investment verdict", async () => {
  const state = makeState(["market", "news", "risk"]);
  let calls = 0;

  const result = await runCommitteeAgent(state, {
    generateReport: async (evidence) => {
      calls++;
      return {
        ...mockReport(evidence),
        executiveSummary: "[MARKET-CLAIM-1] Stable operations.",
        financialSummary: "Verified information is unavailable.",
      };
    },
  });

  assert.equal(calls, 1);
  assert.equal(result.status, "COMPLETED");
  assert.equal(result.report.verdict, "INSUFFICIENT DATA");
  assert.equal(result.usedLLM, true);
});

test("Missing risk evidence still generates business report while withholding investment verdict", async () => {
  const state = makeState(["financial", "market", "news"]);
  let calls = 0;

  const result = await runCommitteeAgent(state, {
    generateReport: async (evidence) => {
      calls++;
      return {
        ...mockReport(evidence),
        riskSummary: "Verified information is unavailable.",
      };
    },
  });

  assert.equal(calls, 1);
  assert.equal(result.status, "COMPLETED");
  assert.equal(result.report.verdict, "INSUFFICIENT DATA");
  assert.equal(result.usedLLM, true);
});

test("All agents rejected skips Gemini", async () => {
  const state = makeState([]);
  let calls = 0;

  const result = await runCommitteeAgent(state, {
    generateReport: async () => {
      calls++;
      throw new Error("Must not execute");
    },
  });

  assert.equal(calls, 0);
  assert.equal(result.supportedClaimCount, 0);
  assert.equal(result.report.verdict, "INSUFFICIENT DATA");
});

test("Eligible evidence invokes committee once", async () => {
  let calls = 0;

  const result = await runCommitteeAgent(makeState(), {
    generateReport: async (evidence) => {
      calls++;
      return mockReport(evidence);
    },
  });

  assert.equal(calls, 1);
  assert.equal(result.usedLLM, true);
  assert.equal(result.report.verdict, "INSUFFICIENT DATA");
});

test("Unknown committee sources are rejected", async () => {
  const result = await runCommitteeAgent(makeState(), {
    generateReport: async (evidence) => ({
      ...mockReport(evidence),
      sources: ["https://example.com/fake"],
    }),
  });

  assert.equal(result.status, "FAILED");
  assert.equal(result.report.verdict, "INSUFFICIENT DATA");
});

test("Unknown committee claim citations are rejected", async () => {
  const result = await runCommitteeAgent(makeState(), {
    generateReport: async (evidence) => ({
      ...mockReport(evidence),
      executiveSummary: "[FINANCIAL-CLAIM-999] Unknown claim.",
    }),
  });

  assert.equal(result.status, "FAILED");
  assert.equal(result.report.verdict, "INSUFFICIENT DATA");
});

test("Company mismatch is rejected", async () => {
  const result = await runCommitteeAgent(makeState(), {
    generateReport: async (evidence) => ({
      ...mockReport(evidence),
      company: "Different Company",
    }),
  });

  assert.equal(result.status, "FAILED");
  assert.equal(result.report.verdict, "INSUFFICIENT DATA");
});

test("Invalid structured output is rejected", async () => {
  const result = await runCommitteeAgent(makeState(), {
    generateReport: async () => ({ invalid: true }),
  });

  assert.equal(result.status, "FAILED");
  assert.equal(result.report.verdict, "INSUFFICIENT DATA");
});

test("Committee failure preserves supported evidence", async () => {
  const result = await runCommitteeAgent(makeState(), {
    generateReport: async () => {
      throw new Error("Mock Gemini failure");
    },
  });

  assert.equal(result.status, "FAILED");
  assert.equal(result.supportedClaimCount, 4);
  assert.equal(result.report.verdict, "INSUFFICIENT DATA");
});

test("Sample report limitation is preserved", async () => {
  const state = makeState();
  state.documentId = "test-document-sample-20";
  state.maxChunks = 20;

  const result = await runCommitteeAgent(state, {
    generateReport: async (evidence) => mockReport(evidence),
  });

  assert.equal(result.sampleReport, true);
  assert.ok(result.report.limitations.some((item) => item.includes("sample")));
});

test("Committee runs once after retry loop, preserves successful agents, excludes rejected analyses, and keeps statuses separate", async () => {
  let committeeCalls = 0;
  let capturedEvidence = null;
  const agentExecutions = { financial: 0, market: 0, news: 0, risk: 0 };

  const makeAnalysis = (agent, attempt) => ({
    agent,
    company: "Test Company",
    status: "SUCCESS",
    analysis: { company: "Test Company", summary: `${agent}-${attempt}` },
    evidence: {
      annualReport: [],
      web: [
        {
          evidenceId: 1,
          title: "Mock source",
          url: `https://example.com/${agent}`,
          content: `${agent} verified fact.`,
        },
      ],
    },
    limitations: [],
  });

  const mockExecutors = Object.fromEntries(
    agents.map((agent) => [
      agent,
      async (_state, opts) => {
        agentExecutions[agent] += 1;
        return makeAnalysis(agent, opts.attempt);
      },
    ])
  );

  const mockVerifier = async (result) => {
    const agent = result.agent;
    const attempt = Number(result.analysis.summary.split("-")[1]);
    // financial passes on attempt 2; news stays rejected on attempt 2; market & risk pass on attempt 1
    const verified =
      agent === "market" ||
      agent === "risk" ||
      (agent === "financial" && attempt >= 2);

    return {
      agent,
      verified,
      evidenceScore: verified ? 100 : 50,
      claims: [
        {
          claim: `${agent} verified fact.`,
          status: verified ? "SUPPORTED" : "UNSUPPORTED",
          evidenceIds: ["WEB-1"],
          evidenceQuote: `${agent} verified fact.`,
          reason: "Mocked",
        },
      ],
      issues: [],
      feedback: verified ? "" : "Retry",
      summary: "Mocked",
      failureType: verified ? null : "EVIDENCE_REJECTED",
    };
  };

  const graph = new StateGraph(ResearchState);
  graph.addNode("prepareDocuments", async () => ({
    documentId: "doc-1",
    documentInfo: { sample: false },
    limitations: [],
    status: "RESEARCHING",
  }));

  for (const agent of agents) {
    graph.addNode(agent, async (state) => {
      const attempt = (state.attempts[agent] || 0) + 1;
      const result = await mockExecutors[agent](state, { attempt });
      return {
        [`${agent}Analysis`]: result,
        attempts: { [agent]: attempt },
        agentStatus: { [agent]: result.status },
        agentLimitations: { [agent]: [] },
      };
    });
  }

  graph.addNode("collectResults", collectResultsNode);
  graph.addNode("verification", async (state) => {
    const verificationResults = {
      financial: await mockVerifier(state.financialAnalysis),
      market: await mockVerifier(state.marketAnalysis),
      news: await mockVerifier(state.newsAnalysis),
      risk: await mockVerifier(state.riskAnalysis),
    };
    return {
      verificationResults,
      failedAgents: Object.keys(verificationResults).filter(
        (a) => !verificationResults[a].verified
      ),
      status: "VERIFICATION_COMPLETED",
    };
  });
  graph.addNode("retry", async (state) =>
    retryFailedAgents(state, { executors: mockExecutors })
  );
  graph.addNode("reverification", async (state) =>
    reverifyRetriedAgents(state, { verifier: mockVerifier })
  );
  graph.addNode("committee", async (state) => {
    const res = await runCommitteeAgent(state, {
      generateReport: async (evidence) => {
        committeeCalls += 1;
        capturedEvidence = evidence;
        return mockReport(evidence);
      },
    });
    const { report, status, ...metadata } = res;
    return {
      finalReport: report,
      committeeStatus: status,
      committeeMetadata: metadata,
    };
  });
  graph.addNode("finalize", finalizeNode);

  graph.addEdge(START, "prepareDocuments");
  for (const agent of agents) {
    graph.addEdge("prepareDocuments", agent);
  }
  graph.addEdge(agents, "collectResults");
  graph.addEdge("collectResults", "verification");
  graph.addConditionalEdges("verification", routeAfterVerification, {
    retry: "retry",
    committee: "committee",
  });
  graph.addEdge("retry", "reverification");
  graph.addConditionalEdges("reverification", routeAfterVerification, {
    retry: "retry",
    committee: "committee",
  });
  graph.addEdge("committee", "finalize");
  graph.addEdge("finalize", END);

  const app = graph.compile();
  const result = await app.invoke(
    {
      company: "Test Company",
      officialDomain: "example.com",
      researchDate: "2026-12-06",
    },
    { recursionLimit: 30 }
  );

  assert.equal(committeeCalls, 1);
  assert.deepEqual(agentExecutions, {
    financial: 2,
    market: 1,
    news: 2,
    risk: 1,
  });
  assert.ok(capturedEvidence);
  assert.deepEqual(capturedEvidence.verifiedAgents.sort(), [
    "financial",
    "market",
    "risk",
  ]);
  assert.deepEqual(capturedEvidence.excludedAgents, ["news"]);
  assert.ok(
    capturedEvidence.claims.every((c) => c.agent !== "news"),
    "Rejected news analysis must not be passed to committee"
  );
  assert.equal(result.committeeStatus, "COMPLETED");
  assert.equal(result.status, "PARTIAL");
  assert.equal(result.finalReport.verdict, "INSUFFICIENT DATA");
});
