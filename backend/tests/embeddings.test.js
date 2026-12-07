
import assert from "node:assert/strict";

import {
    embedQuery,
    embedChunks
} from "../rag/embeddings.js";

function cosineSimilarity(a, b) {

    if (a.length !== b.length) {
        throw new Error("Vector dimension mismatch");
    }

    let dotProduct = 0;

    let magnitudeA = 0;

    let magnitudeB = 0;

    for (let i = 0; i < a.length; i++) {

        dotProduct += a[i] * b[i];

        magnitudeA += a[i] * a[i];

        magnitudeB += b[i] * b[i];

    }

    const denominator =
        Math.sqrt(magnitudeA) *
        Math.sqrt(magnitudeB);

    if (denominator === 0) {
        throw new Error("Zero magnitude vector");
    }

    return dotProduct / denominator;
}

async function testEmbeddings() {

    try {

        console.log("Starting Embedding Test...");

        const chunks = [

            {
                pageContent:
                    "Infosys reported strong revenue growth and increased net profit.",

                metadata: {
                    chunkIndex: 0
                }
            },

            {
                pageContent:
                    "Infosys maintains healthy operating margins and profitability.",

                metadata: {
                    chunkIndex: 1
                }
            },

            {
                pageContent:
                    "The company organizes cricket tournaments for employees.",

                metadata: {
                    chunkIndex: 2
                }
            }

        ];

        const query = "How profitable is Infosys?";

        const queryVector = await embedQuery(query);

        const embeddedChunks = await embedChunks(chunks);

        assert.ok(queryVector.length > 0);

        assert.equal(
            embeddedChunks.length,
            chunks.length
        );

        for (const chunk of embeddedChunks) {

            assert.equal(
                chunk.embedding.length,
                queryVector.length
            );

            assert.ok(
                chunk.embedding.every(Number.isFinite)
            );

        }

        console.log("\nQuery:", query);

        console.log(
            "Vector Dimensions:",
            queryVector.length
        );

        console.log(
            "First 10 Values:",
            queryVector.slice(0, 10)
        );

        const results = embeddedChunks.map(chunk => ({

            text: chunk.pageContent,

            similarity: cosineSimilarity(
                queryVector,
                chunk.embedding
            )

        }));

        results.sort(
            (a, b) => b.similarity - a.similarity
        );

        console.log("\nSimilarity Results:");

        console.log(
            JSON.stringify(results, null, 2)
        );

        console.log("\nEmbedding test successful!");

    } catch (error) {

        console.error(
            "Embedding test failed:",
            error.message
        );

        process.exitCode = 1;

    }

}

testEmbeddings();
