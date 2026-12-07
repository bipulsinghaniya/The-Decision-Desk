
import pdfParse from "pdf-parse/lib/pdf-parse.js";
import { assertSafeRemoteUrl } from "../utils/urlSecurity.js";

const MAX_PDF_SIZE = 30 * 1024 * 1024;

export async function loadPdfDocument(
    document,
    officialDomain
) {

    // Step 1: Validate URL & resolved IP (SSRF protection)

    const url = await assertSafeRemoteUrl(
        document.url,
        officialDomain
    );

    console.log(`[RAG] Downloading: ${document.title}`);

    // Step 2: Download PDF

    const response = await fetch(url, {

        signal: AbortSignal.timeout(60000),

        redirect: "error"

    });

    if (!response.ok) {
        throw new Error(
            `PDF download failed: ${response.status}`
        );
    }

    // Step 3: Check PDF size

    const contentLength = Number(
        response.headers.get("content-length") || 0
    );

    if (contentLength > MAX_PDF_SIZE) {
        throw new Error("PDF exceeds 30 MB limit");
    }

    const reader = response.body.getReader();

    const chunks = [];

    let totalSize = 0;

    while (true) {

        const { done, value } = await reader.read();

        if (done) break;

        totalSize += value.byteLength;

        if (totalSize > MAX_PDF_SIZE) {

            await reader.cancel();

            throw new Error("PDF exceeds 30 MB limit");

        }

        chunks.push(Buffer.from(value));
    }

    // Step 4: Convert into Buffer

    const buffer = Buffer.concat(chunks);

    if (buffer.subarray(0, 5).toString() !== "%PDF-") {
        throw new Error("Invalid PDF file");
    }

    console.log(
        `[RAG] Downloaded ${(buffer.length / 1024 / 1024).toFixed(2)} MB`
    );

    // Step 5: Extract page-level text

    console.log("[RAG] Extracting PDF text...");

    const pages = [];

    let pageNumber = 0;

    const parsed = await pdfParse(buffer, {

        pagerender: async (pageData) => {

            pageNumber++;

            const content =
                await pageData.getTextContent();

            const text = content.items
                .map(item => item.str)
                .join(" ");

            pages.push({

                pageNumber,

                text

            });

            return text;
        }

    });

    if (!parsed.text.trim()) {
        throw new Error("No readable text found");
    }

    console.log(`[RAG] Total pages: ${parsed.numpages}`);

    console.log(
        `[RAG] Extracted characters: ${parsed.text.length}`
    );

    // Step 6: Return structured document

    return {

        company: document.company,

        title: document.title,

        source: document.url,

        reportYear: document.reportYear,

        type: document.type,

        totalPages: parsed.numpages,

        text: parsed.text,

        pages

    };
}
