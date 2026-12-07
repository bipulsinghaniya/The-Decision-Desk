import { createLLM } from "../config/llm.js";

import {
    financialSchema,
    marketSchema,
    newsSchema,
    riskSchema,
    committeeSchema
} from "../schemas/researchSchema.js";

import { financialPrompt } from "../prompts/financialPrompt.js";
import { marketPrompt } from "../prompts/marketPrompt.js";
import { newsPrompt } from "../prompts/newsPrompt.js";
import { riskPrompt } from "../prompts/riskPrompt.js";
import { committeePrompt } from "../prompts/committeePrompt.js";

async function testAllSchemas() {

    try {

        const llm = createLLM();

        const input = {
            company: "Example Motors",

            researchData: `
                Revenue increased by 12%.
                Net profit increased by 8%.
                Debt increased by 5%.
                Operating cash flow remained positive.

                Competitor: Example Auto.
                The electric vehicle industry is growing.

                The company announced a new factory.

                Major risks include rising debt
                and increasing competition.

                Source: Simulated research data.
            `
        };

        const agents = [

            {
                name: "Financial",
                prompt: financialPrompt,
                schema: financialSchema
            },

            {
                name: "Market",
                prompt: marketPrompt,
                schema: marketSchema
            },

            {
                name: "News",
                prompt: newsPrompt,
                schema: newsSchema
            },

            {
                name: "Risk",
                prompt: riskPrompt,
                schema: riskSchema
            }

        ];

        const results = {};

        for (const agent of agents) {

            console.log(`\nTesting ${agent.name} Schema...`);

            const structuredLLM =
                llm.withStructuredOutput(agent.schema);

            const chain =
                agent.prompt.pipe(structuredLLM);

            const response = await chain.invoke(input);

            const validated =
                agent.schema.parse(response);

            results[agent.name] = validated;

            console.log(
                JSON.stringify(validated, null, 2)
            );

            console.log(`${agent.name} Schema: PASSED`);

        }

        console.log("\nTesting Committee Schema...");

        const committeeLLM =
            llm.withStructuredOutput(committeeSchema);

        const committeeChain =
            committeePrompt.pipe(committeeLLM);

        const committeeResponse =
            await committeeChain.invoke({

                company: input.company,

                financialAnalysis:
                    JSON.stringify(results.Financial),

                marketAnalysis:
                    JSON.stringify(results.Market),

                newsAnalysis:
                    JSON.stringify(results.News),

                riskAnalysis:
                    JSON.stringify(results.Risk)

            });

        const finalReport =
            committeeSchema.parse(committeeResponse);

        console.log(
            JSON.stringify(finalReport, null, 2)
        );

        console.log("Committee Schema: PASSED");

        console.log("\nAll structured output tests passed!");

    } catch (error) {

        console.error("Schema test failed:");
        console.error(error.message);

        process.exitCode = 1;

    }
}

testAllSchemas();