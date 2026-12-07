import { runResearchAgent } from "./researchAgent.js";

import { marketPrompt } from "../prompts/marketPrompt.js";

import { marketSchema } from "../schemas/researchSchema.js";

export async function runMarketAgent(company, documentId, options = {}) {
  const ragQuery = `
        ${company} business strategy,
        market position,
        competitive advantages,
        business segments,
        industry trends,
        growth opportunities,
        geographic markets and competition.
    `;

  const webQuery = `
        ${company} latest market position,
        major competitors,
        industry growth,
        competitive advantages,
        business strategy and market challenges.
    `;

  return runResearchAgent({
    agentName: "Market",

    company,
    documentId,

    prompt: marketPrompt,
    schema: marketSchema,

    ragQuery,
    webQuery,

    useRag: true,
    topK: 10,
    maxResults: 5,

    feedback: options.feedback || "",
    attempt: options.attempt || 1,
  });
}
