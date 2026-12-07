import { createLLM } from "../config/llm.js";
import { financialPrompt } from "../prompts/financialPrompt.js";

async function testPrompt() {

    try {

        const llm = createLLM();

        const chain = financialPrompt.pipe(llm);

        const input = {
            company: "Example Motors",

            researchData: `
                Revenue increased by 12%.
                Net profit increased by 8%.
                Total debt increased by 5%.
                Operating cash flow remained positive.
            `
        };

        console.log("Executing financial research chain...");

        const response = await chain.invoke(input);

        console.log("\nFinancial Analysis:");
        console.log(response.content);

        console.log("\nPrompt test successful!");

    } catch (error) {

        console.error("Prompt test failed:");
        console.error(error.message);
        process.exitCode = 1;

    }
}

testPrompt();