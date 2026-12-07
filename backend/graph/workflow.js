import { StateGraph, START, END } from "@langchain/langgraph";

import { ResearchState } from "./state.js";

import {
  prepareDocumentsNode,
  financialNode,
  marketNode,
  newsNode,
  riskNode,
  collectResultsNode,
  verificationNode,
  retryNode,
  reverificationNode,
  committeeNode,
  finalizeNode,
} from "./nodes.js";

import { routeAfterVerification } from "./edges.js";

// ==========================================
// CREATE GRAPH
// ==========================================

const graph = new StateGraph(ResearchState);

// ==========================================
// REGISTER NODES
// ==========================================

graph.addNode("prepareDocuments", prepareDocumentsNode);

graph.addNode("financial", financialNode);

graph.addNode("market", marketNode);

graph.addNode("news", newsNode);

graph.addNode("risk", riskNode);

graph.addNode("collectResults", collectResultsNode);

graph.addNode("verification", verificationNode);

graph.addNode("retry", retryNode);

graph.addNode("reverification", reverificationNode);

graph.addNode("committee", committeeNode);

graph.addNode("finalize", finalizeNode);

// ==========================================
// START
// ==========================================

graph.addEdge(START, "prepareDocuments");

// ==========================================
// PARALLEL AGENT EXECUTION
// ==========================================

graph.addEdge("prepareDocuments", "financial");

graph.addEdge("prepareDocuments", "market");

graph.addEdge("prepareDocuments", "news");

graph.addEdge("prepareDocuments", "risk");

// ==========================================
// WAIT FOR ALL INITIAL AGENTS
// ==========================================

graph.addEdge(["financial", "market", "news", "risk"], "collectResults");

// ==========================================
// INITIAL VERIFICATION
// ==========================================

graph.addEdge("collectResults", "verification");

// ==========================================
// CONDITIONAL ROUTING
// ==========================================

graph.addConditionalEdges("verification", routeAfterVerification, {
  retry: "retry",

  committee: "committee",
});

// ==========================================
// RETRY LOOP
// ==========================================

graph.addEdge("retry", "reverification");

graph.addConditionalEdges("reverification", routeAfterVerification, {
  retry: "retry",

  committee: "committee",
});

// ==========================================
// COMMITTEE & FINALIZE
// ==========================================

graph.addEdge("committee", "finalize");

graph.addEdge("finalize", END);

// ==========================================
// COMPILE GRAPH
// ==========================================

export const researchWorkflow = graph.compile();

// ==========================================
// EXECUTE GRAPH
// ==========================================

export async function runResearchWorkflow({
  company,
  officialDomain,
  maxChunks = null,
  onProgress,
}) {
  if (!company?.trim()) {
    throw new Error("Company name is required");
  }

  if (!officialDomain?.trim()) {
    throw new Error("Official domain is required");
  }

  if (maxChunks !== null && (!Number.isInteger(maxChunks) || maxChunks < 1)) {
    throw new Error("Invalid maxChunks");
  }

  console.log(`[LangGraph] Starting research for ${company}`);

  const invokeConfig = {
    recursionLimit: 30,
  };

  if (typeof onProgress === "function") {
    invokeConfig.configurable = { onProgress };
  }

  const result = await researchWorkflow.invoke(
    {
      company,

      officialDomain,

      maxChunks,

      researchDate: new Date().toISOString().slice(0, 10),
    },
    invokeConfig
  );

  console.log("[LangGraph] Workflow finished");

  return result;
}
