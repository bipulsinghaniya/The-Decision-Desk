
import assert from "node:assert/strict";

import {
    discoverAnnualReports
} from "../rag/documentDiscovery.js";

import {
    loadPdfDocument
} from "../rag/documentLoader.js";

import {
    splitDocument
} from "../rag/textSplitter.js";

async function testTextSplitter() {

    try {

        console.log("Starting Text Splitter Test...");

        const company = "Infosys";

        const officialDomain = "infosys.com";

        // Step 1: Discover PDF

        const documents = await discoverAnnualReports(
            company,
            officialDomain
        );

        if (documents.length === 0) {

            throw new Error("No annual reports found");

        }

        // Step 2: Load PDF

        const loadedDocument = await loadPdfDocument(
            documents[0],
            officialDomain
        );

        // Step 3: Split document

        const chunks = await splitDocument(
            loadedDocument,
            {
                chunkSize: 1000,
                chunkOverlap: 200
            }
        );

        assert.ok(chunks.length > 0);

        assert.ok(
            chunks.every(chunk =>
                chunk.pageContent.length <= 1000 &&
                chunk.metadata.pageNumber >= 1 &&
                chunk.metadata.pageNumber <=
                    loadedDocument.totalPages
            )
        );

        console.log("\nChunk Statistics:");

        console.log(
            "Total Pages:",
            loadedDocument.totalPages
        );

        console.log(
            "Total Characters:",
            loadedDocument.text.length
        );

        console.log(
            "Total Chunks:",
            chunks.length
        );

        console.log("\nFirst 3 Chunks:");

        console.log(
            JSON.stringify(
                chunks.slice(0, 3),
                null,
                2
            )
        );

        console.log(
            "\nText splitter test successful!"
        );

    } catch (error) {

        console.error(
            "Text splitter test failed:",
            error.message
        );

        process.exitCode = 1;

    }

}

testTextSplitter();
