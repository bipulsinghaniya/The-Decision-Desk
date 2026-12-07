
import {
    RecursiveCharacterTextSplitter
} from "@langchain/textsplitters";

export async function splitDocument(
    document,
    options = {}
) {

    const {
        chunkSize = 1000,
        chunkOverlap = 200
    } = options;

    console.log("[RAG] Splitting document...");

    const splitter = new RecursiveCharacterTextSplitter({

        chunkSize,

        chunkOverlap

    });

    const chunks = [];

    let chunkIndex = 0;

    for (const page of document.pages) {

        if (!page.text.trim()) continue;

        const pageChunks = await splitter.splitText(
            page.text
        );

        for (const text of pageChunks) {

            chunks.push({

                pageContent: text,

                metadata: {

                    company: document.company,

                    title: document.title,

                    source: document.source,

                    reportYear: document.reportYear,

                    type: document.type,

                    pageNumber: page.pageNumber,

                    chunkIndex: chunkIndex++

                }

            });

        }

    }

    console.log(
        `[RAG] Created ${chunks.length} chunks`
    );

    return chunks;
}
