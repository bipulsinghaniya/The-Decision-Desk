import assert from "node:assert/strict";
import { StateGraph, START, END } from "@langchain/langgraph";
import { ResearchState } from "../graph/state.js";
import { collectResultsNode, finalizeNode } from "../graph/nodes.js";
import { routeAfterVerification } from "../graph/edges.js";
import {
  retryFailedAgents,
  reverifyRetriedAgents,
} from "../services/retryService.js";

function makeAnalysis(agent, attempt) {
  return {
    agent,
    company: "Example Corp",
    status: "SUCCESS",
    analysis: {
      company: "Example Corp",
      summary: `${agent} output attempt ${attempt}`,
    },
    evidence: { annualReport: [], web: [] },
    limitations: [],
    marker: `${agent}-${attempt}`,
  };
}

async function runMockedGraphIntegrationTest() {
  let prepareCount = 0;

  const mockExecutors = {
    financial: async (state, opts) => makeAnalysis("financial", opts.attempt),
    market: async (state, opts) => makeAnalysis("market", opts.attempt),
    news: async (state, opts) => makeAnalysis("news", opts.attempt),
    risk: async (state, opts) => makeAnalysis("risk", opts.attempt),
  };

  const mockVerifier = async (result, _opts, attemptOverride) => {
    const agent = result.agent;
    const attempt = attemptOverride ?? Number(result.marker.split("-")[1]);

    // Initial verification: financial fails, market passes, news fails, risk passes
    // Second attempt: financial passes, news still fails -> stops at MAX_AGENT_ATTEMPTS = 2
    const verified =
      agent === "market" ||
      agent === "risk" ||
      (agent === "financial" && attempt >= 2);

    return {
      agent,
      verified,
      evidenceScore: verified ? 92 : 65,
      claims: [],
      issues: [],
      feedback: verified ? "" : `Fix ${agent} claims`,
      summary: verified ? "Verified" : "Rejected",
      failureType: verified ? null : "EVIDENCE_REJECTED",
    };
  };

  const graph = new StateGraph(ResearchState);

  graph.addNode("prepareDocuments", async () => {
    prepareCount += 1;
    return {
      documentId: "mock-doc-id",
      documentInfo: { cached: true },
      limitations: [],
      status: "RESEARCHING",
    };
  });

  const makeInitialAgentNode = (agent, field) => async (state) => {
    const attempt = (state.attempts[agent] || 0) + 1;
    const result = await mockExecutors[agent](state, { attempt, feedback: "" });
    return {
      [field]: result,
      attempts: { [agent]: attempt },
      agentStatus: { [agent]: result.status },
      agentLimitations: { [agent]: [] },
    };
  };

  graph.addNode("financial", makeInitialAgentNode("financial", "financialAnalysis"));
  graph.addNode("market", makeInitialAgentNode("market", "marketAnalysis"));
  graph.addNode("news", makeInitialAgentNode("news", "newsAnalysis"));
  graph.addNode("risk", makeInitialAgentNode("risk", "riskAnalysis"));
  graph.addNode("collectResults", collectResultsNode);

  graph.addNode("verification", async (state) => {
    const verificationResults = {
      financial: await mockVerifier(state.financialAnalysis),
      market: await mockVerifier(state.marketAnalysis),
      news: await mockVerifier(state.newsAnalysis),
      risk: await mockVerifier(state.riskAnalysis),
    };
    const failedAgents = Object.keys(verificationResults).filter(
      (a) => !verificationResults[a].verified
    );
    return {
      verificationResults,
      failedAgents,
      status: "VERIFICATION_COMPLETED",
    };
  });

  graph.addNode("retry", async (state) =>
    retryFailedAgents(state, { executors: mockExecutors })
  );

  graph.addNode("reverification", async (state) =>
    reverifyRetriedAgents(state, {
      verifier: async (res) => mockVerifier(res),
    })
  );

  graph.addNode("committee", async (state) => ({
    finalReport: null,
    committeeStatus: "INSUFFICIENT_DATA",
    committeeMetadata: { usedLLM: false },
  }));

  graph.addNode("finalize", finalizeNode);

  graph.addEdge(START, "prepareDocuments");
  graph.addEdge("prepareDocuments", "financial");
  graph.addEdge("prepareDocuments", "market");
  graph.addEdge("prepareDocuments", "news");
  graph.addEdge("prepareDocuments", "risk");
  graph.addEdge(["financial", "market", "news", "risk"], "collectResults");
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
      company: "Example Corp",
      officialDomain: "example.com",
      researchDate: "2026-12-06",
    },
    { recursionLimit: 30 }
  );

  assert.equal(prepareCount, 1, "prepareDocuments must execute only once");
  assert.deepEqual(result.attempts, {
    financial: 2,
    market: 1,
    news: 2,
    risk: 1,
  });
  assert.equal(result.marketAnalysis.marker, "market-1");
  assert.equal(result.riskAnalysis.marker, "risk-1");
  assert.equal(result.financialAnalysis.marker, "financial-2");
  assert.equal(result.newsAnalysis.marker, "news-2");
  assert.deepEqual(result.failedAgents, ["news"]);
  assert.equal(result.status, "PARTIAL");

  console.log("PASS: Mocked LangGraph integration test (attempts={2,1,2,1}, prepareCount=1, status=PARTIAL)");
}

runMockedGraphIntegrationTest().catch((err) => {
  console.error("Mocked LangGraph integration test failed:", err);
  process.exitCode = 1;
});
