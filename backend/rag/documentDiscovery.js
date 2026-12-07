
import { searchTavily } from "../tools/searchTool.js";

function extractReportYear(title) {

    const match = title.match(
        /\b(20\d{2})\s*[-–—/]\s*(20\d{2}|\d{2})\b/
    );

    if (match) {

        const startYear = Number(match[1]);

        let endYear = Number(match[2]);

        if (endYear < 100) {
            endYear =
                Math.floor(startYear / 100) * 100
                + endYear;
        }

        return endYear;
    }

    const years = title.match(/\b20\d{2}\b/g);

    return years
        ? Math.max(...years.map(Number))
        : 0;
}

export async function discoverAnnualReports(
    company,
    officialDomain
) {

    console.log("[RAG] Improved Document Discovery V2");

    console.log(
        `[RAG] Discovering annual reports for ${company}`
    );

    const query = `${company} latest full annual report investor relations filetype:pdf site:${officialDomain}`;

    const results = await searchTavily(query, {
        maxResults: 10,
        searchDepth: "advanced"
    });

    const documents = [];

    for (const result of results) {

        try {

            const url = new URL(result.url);

            const isPdf = url.pathname
                .toLowerCase()
                .endsWith(".pdf");

            const isOfficial =
                url.hostname === officialDomain ||
                url.hostname.endsWith(`.${officialDomain}`);

            const isAnnualReport =
                /annual[\s_-]*report/i.test(result.title);

            const isPartialReport =
                /corporate.governance|management.discussion|notice|\/pdf\/mda\.pdf/i
                .test(`${result.title} ${url.pathname}`);

            if (
                url.protocol !== "https:" ||
                !isPdf ||
                !isOfficial ||
                !isAnnualReport ||
                isPartialReport
            ) {
                continue;
            }

            documents.push({

                company,

                title: result.title,

                url: result.url,

                type: "annual_report",

                reportYear: extractReportYear(
                    result.title
                ),

                score: result.score

            });

        } catch {
            continue;
        }
    }

    const uniqueDocuments = [
        ...new Map(
            documents.map(doc => [doc.url, doc])
        ).values()
    ];

    uniqueDocuments.sort((a, b) => {

        return (
            b.reportYear - a.reportYear ||
            b.score - a.score
        );

    });

    console.log(
        `[RAG] Found ${uniqueDocuments.length} PDF documents`
    );

    return uniqueDocuments;
}
