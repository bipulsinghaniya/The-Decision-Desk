import { runResearchAgent } from "./researchAgent.js";

import { newsPrompt } from "../prompts/newsPrompt.js";

import { newsSchema } from "../schemas/researchSchema.js";

export async function runNewsAgent(company, options = {}) {
  const currentDate =
    options.researchDate || new Date().toISOString().slice(0, 10);

  const startDate = new Date(`${currentDate}T00:00:00Z`);

  startDate.setUTCDate(startDate.getUTCDate() - 30);

  const fromDate = startDate.toISOString().slice(0, 10);

  const webQuery = `
        ${company} latest news
        from ${fromDate} to ${currentDate},

        official announcements,
        quarterly results,
        business partnerships,
        acquisitions,
        management changes,
        major contracts,
        regulatory developments
        and upcoming events.

        Include publication dates.
    `;

  const dateInstructions = `
        Only include news published between
        ${fromDate} and ${currentDate}.

        Use YYYY-MM-DD for publication dates.

        Do not include upcoming events
        whose dates are earlier than ${currentDate}.

        If a publication date cannot be
        established, disclose the limitation.

        Do not invent dates.
    `;

  return runResearchAgent({
    agentName: "News",

    company,

    prompt: newsPrompt,
    schema: newsSchema,

    webQuery,

    useRag: false,
    maxResults: 8,

    feedback: [dateInstructions, options.feedback || ""].join("\n"),

    attempt: options.attempt || 1,
  });
}
