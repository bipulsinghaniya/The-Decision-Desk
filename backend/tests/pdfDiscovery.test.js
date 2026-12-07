
import { discoverAnnualReports } from "../rag/documentDiscovery.js";

console.log("Starting PDF Discovery Test...");

async function testPdfDiscovery() {
    try {

        const documents = await discoverAnnualReports(
            "Infosys",
            "infosys.com"
        );

        console.log("Total Documents:", documents.length);

        console.log(JSON.stringify(documents, null, 2));

        if (documents.length === 0) {
            throw new Error("No annual report PDFs found");
        }

        console.log("PDF discovery test successful!");

    } catch (error) {

        console.error("PDF discovery failed:", error.message);

        process.exitCode = 1;
    }
}

testPdfDiscovery();
