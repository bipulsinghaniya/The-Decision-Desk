import { createLLM } from "../config/llm.js";

async function testLLM() {

    try {

        console.log("Initializing Gemini LLM...");

        const llm = createLLM();

        console.log("Sending prompt to Gemini...");

        const response = await llm.invoke(
            "Explain machine learning in two simple sentences."
        );

        console.log("\nGemini Response:");
        console.log(response.content);

        console.log("\nLLM test successful!");

    } catch (error) {

        console.error("LLM test failed:");
        console.error(error.message);
        process.exitCode = 1;

    }
}

testLLM();