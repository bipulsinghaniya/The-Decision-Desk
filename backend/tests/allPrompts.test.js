
import assert from "node:assert/strict";

import { financialPrompt } from "../prompts/financialPrompt.js";
import { marketPrompt } from "../prompts/marketPrompt.js";
import { newsPrompt } from "../prompts/newsPrompt.js";
import { riskPrompt } from "../prompts/riskPrompt.js";
import { committeePrompt } from "../prompts/committeePrompt.js";

async function testAllPrompts() {

    try {

        const input = {
            company: "Example Motors",
            researchData: "Sample research data for testing."
        };

        const prompts = [
            { name: "Financial", prompt: financialPrompt },
            { name: "Market", prompt: marketPrompt },
            { name: "News", prompt: newsPrompt },
            { name: "Risk", prompt: riskPrompt }
        ];

        for (const item of prompts) {

            const messages =
                await item.prompt.formatMessages(input);

            assert.equal(messages.length, 2);

            assert.ok(
                messages[1].content.includes(input.company)
            );

            assert.ok(
                messages[1].content.includes(input.researchData)
            );

            console.log(`${item.name} Prompt: PASSED`);
        }

        const committeeInput = {
            company: "Example Motors",
            financialAnalysis: "Sample financial findings.",
            marketAnalysis: "Sample market findings.",
            newsAnalysis: "Sample news findings.",
            riskAnalysis: "Sample risk findings."
        };

        const committeeMessages =
            await committeePrompt.formatMessages(committeeInput);

        assert.equal(committeeMessages.length, 2);

        for (const value of Object.values(committeeInput)) {
            assert.ok(
                committeeMessages[1].content.includes(value)
            );
        }

        console.log("Committee Prompt: PASSED");

        console.log("\nAll prompt template tests passed!");

    } catch (error) {

        console.error("Prompt test failed:", error.message);

        process.exitCode = 1;
    }
}

testAllPrompts();
