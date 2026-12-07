
import { searchTavily } from "../tools/searchTool.js";

import { createLLM } from "../config/llm.js";

import { financialPrompt } from "../prompts/financialPrompt.js";

import { financialSchema } from "../schemas/researchSchema.js";

async function testLiveResearch() {

    try {

        const company = "Infosys";

        // Step 1: Collect actual data

        console.log("\nCollecting financial data...");

        const searchResults = await searchTavily(
            `${company} latest financial results revenue 
             net profit total debt operating cash flow`,
            {
                maxResults: 5,
                searchDepth: "advanced"
            }
        );

        if (searchResults.length === 0) {
            throw new Error("No research data found");
        }

        // Step 2: Prepare research context

        const researchData = searchResults.map(
            (result, index) => `
                Source ${index + 1}

                Title: ${result.title}

                URL: ${result.url}

                Content: ${result.content}
            `
        ).join("\n\n");

        console.log("\nCollected Sources:");

        searchResults.forEach((result) => {
            console.log(result.url);
        });

        // Step 3: Initialize Gemini

        const llm = createLLM();

        // Step 4: Connect Zod schema

        const structuredLLM =
            llm.withStructuredOutput(financialSchema);

        // Step 5: Create LangChain pipeline

        const chain =
            financialPrompt.pipe(structuredLLM);

        // Step 6: Analyze actual research data

        console.log("\nAnalyzing financial data...");

        const response = await chain.invoke({
            company,
            researchData
        });

        // Step 7: Validate response

        const validatedResponse =
            financialSchema.parse(response);

        // Step 8: Display final result

        console.log("\nLive Financial Analysis:");

        console.log(
            JSON.stringify(validatedResponse, null, 2)
        );

        console.log("\nLive research test successful!");

    } catch (error) {

        console.error("Live research test failed:");

        console.error(error.message);

        process.exitCode = 1;
    }
}

testLiveResearch();
