import { TavilySearch } from "@langchain/tavily";
import dotenv from "dotenv";

dotenv.config();

export async function searchTavily(query, options = {}) {

    if (!process.env.TAVILY_API_KEY) {
        throw new Error("TAVILY_API_KEY is missing");
    }

    const {
        maxResults = 5,
        searchDepth = "basic"
    } = options;

    const searchTool = new TavilySearch({
        maxResults,
        searchDepth,
        includeAnswer: false,
        includeRawContent: false
    });

    console.log(`[Tavily] Searching: ${query}`);

    const response = await searchTool.invoke({
        query
    });

    const data = typeof response === "string"
        ? JSON.parse(response)
        : response;

    if (!Array.isArray(data.results)) {
        throw new Error("Invalid Tavily search response");
    }

    const results = data.results.map((item) => ({
        title: item.title,
        url: item.url,
        content: item.content,
        score: item.score
    }));

    console.log(`[Tavily] Found ${results.length} results`);

    return results;
}
