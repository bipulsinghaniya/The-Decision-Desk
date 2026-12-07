
import {
    discoverAnnualReports
} from "../rag/documentDiscovery.js";

import {
    loadPdfDocument
} from "../rag/documentLoader.js";

async function testPdfLoader() {

    try {

        const company = "Infosys";

        const officialDomain = "infosys.com";

        const documents = await discoverAnnualReports(
            company,
            officialDomain
        );

        if (documents.length === 0) {

            throw new Error("No annual reports found");

        }

        let loadedDocument = null;

        for (const document of documents.slice(0, 3)) {

            try {

                console.log(
                    "\nSelected Report:",
                    document.title
                );

                console.log(
                    "Report Year:",
                    document.reportYear
                );

                loadedDocument = await loadPdfDocument(
                    document,
                    officialDomain
                );

                break;

            } catch (error) {

                console.warn(
                    "Skipping PDF:",
                    error.message
                );

            }

        }

        if (!loadedDocument) {

            throw new Error("No usable PDF could be loaded");

        }

        console.log("\nDocument Information:");

        console.log("Company:", loadedDocument.company);

        console.log("Title:", loadedDocument.title);

        console.log("Year:", loadedDocument.reportYear);

        console.log("Source:", loadedDocument.source);

        console.log("Pages:", loadedDocument.totalPages);

        console.log(
            "Characters:",
            loadedDocument.text.length
        );

        console.log("\nExtracted Text Preview:");

        console.log(
            loadedDocument.text.slice(0, 2000)
        );

        console.log("\nFirst Page Metadata:");

        console.log({

            pageNumber:
                loadedDocument.pages[0].pageNumber,

            text:
                loadedDocument.pages[0].text.slice(0, 500)

        });

        console.log("\nPDF loader test successful!");

    } catch (error) {

        console.error(
            "PDF loader test failed:",
            error.message
        );

        process.exitCode = 1;

    }

}

testPdfLoader();
