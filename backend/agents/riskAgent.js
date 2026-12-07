import { runResearchAgent } from "./researchAgent.js";

import { riskPrompt } from "../prompts/riskPrompt.js";

import { riskSchema } from "../schemas/researchSchema.js";

export async function runRiskAgent(company, documentId, options = {}) {
  const ragQuery = `
        ${company} risk management,
        financial risks,
        operational risks,
        regulatory compliance,
        cybersecurity risks,
        foreign exchange exposure,
        legal liabilities,
        customer concentration,
        competitive risks,
        economic uncertainty
        and risk mitigation strategies.
    `;

  const webQuery = `
        ${company} latest business risks,
        financial challenges,
        regulatory investigations,
        lawsuits,
        cybersecurity incidents,
        competitive pressure,
        economic slowdown
        and operational challenges.
    `;

  return runResearchAgent({
    agentName: "Risk",

    company,
    documentId,

    prompt: riskPrompt,
    schema: riskSchema,

    ragQuery,
    webQuery,

    useRag: true,
    topK: 10,
    maxResults: 5,

    feedback: options.feedback || "",
    attempt: options.attempt || 1,
  });
}
