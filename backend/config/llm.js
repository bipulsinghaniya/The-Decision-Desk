import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import dotenv from "dotenv";

dotenv.config();

export function createLLM(options = {}) {

    if (!process.env.GOOGLE_API_KEY) {
        throw new Error("GOOGLE_API_KEY is missing");
    }

    const {
        model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
        temperature = 0.2
    } = options;

    return new ChatGoogleGenerativeAI({
        model,
        apiKey: process.env.GOOGLE_API_KEY,
        temperature,
        maxRetries: 0
    });
}