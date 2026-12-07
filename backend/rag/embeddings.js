
import { Embeddings } from "@langchain/core/embeddings";

import { GoogleGenerativeAI } from "@google/generative-ai";

import dotenv from "dotenv";

dotenv.config();


export class CustomGeminiEmbeddings extends Embeddings {

    constructor(options) {

        super(options);

        this.genAI = new GoogleGenerativeAI(
            options.apiKey
        );

        this.model = this.genAI.getGenerativeModel({

            model: options.model

        });

        this.outputDimensionality =
            options.outputDimensionality;

    }


    async embedQuery(text) {

        if (!text?.trim()) {
            throw new Error("Embedding text is empty");
        }

        const response = await this.model.embedContent({

            content: {
                parts: [{ text }]
            },

            outputDimensionality:
                this.outputDimensionality

        });

        const vector = response.embedding.values;

        if (
            !Array.isArray(vector) ||
            vector.length !== this.outputDimensionality ||
            !vector.every(Number.isFinite)
        ) {
            throw new Error("Invalid embedding vector");
        }

        return vector;
    }


    async embedDocuments(documents) {

        const vectors = [];

        for (const document of documents) {

            const vector = await this.embedQuery(
                document
            );

            vectors.push(vector);

        }

        return vectors;
    }

}


let embeddingModel;


export function createEmbeddingModel() {

    if (!process.env.GOOGLE_API_KEY) {

        throw new Error("GOOGLE_API_KEY is missing");

    }

    if (!embeddingModel) {

        embeddingModel = new CustomGeminiEmbeddings({

            apiKey: process.env.GOOGLE_API_KEY,

            model: process.env.GEMINI_EMBEDDING_MODEL
                || "gemini-embedding-2",

            outputDimensionality: Number(
                process.env.RAG_EMBEDDING_DIMENSIONS
                || 1024
            )

        });

    }

    return embeddingModel;
}


export async function embedQuery(query) {

    const model = createEmbeddingModel();

    console.log("[RAG] Generating query embedding...");

    return model.embedQuery(query);
}


export async function embedChunks(chunks) {

    const model = createEmbeddingModel();

    const texts = chunks.map(
        chunk => chunk.pageContent
    );

    console.log(
        `[RAG] Embedding ${texts.length} chunks`
    );

    const vectors = await model.embedDocuments(texts);

    return chunks.map((chunk, index) => ({

        ...chunk,

        embedding: vectors[index]

    }));
}
