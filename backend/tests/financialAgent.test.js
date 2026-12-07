
import assert from "node:assert/strict";

import {
    runFinancialAgent
} from "../agents/financialAgent.js";

import {
    prepareCompanyDocuments
} from "../rag/ragService.js";

import {
    financialSchema
} from "../schemas/researchSchema.js";


async function testFinancialAgent() {

    try {

        console.log(
            "Starting Financial Agent Test..."
        );


        const company = "Infosys";

        const officialDomain = "infosys.com";


        // ==================================
        // STEP 1: PREPARE ANNUAL REPORT
        // ==================================

        const report =
            await prepareCompanyDocuments(

                company,

                officialDomain,

                {
                    maxChunks: 20
                }

            );


        console.log("\nPrepared Report:");

        console.log(report);


        // ==================================
        // STEP 2: EXECUTE FINANCIAL AGENT
        // ==================================

        const result = await runFinancialAgent(

            company,

            report.documentId

        );


        // ==================================
        // STEP 3: VALIDATE RESULT
        // ==================================

        assert.equal(
            result.agent,
            "financial"
        );

        assert.equal(
            result.company,
            company
        );

        assert.ok(
            ["SUCCESS", "PARTIAL"].includes(
                result.status
            )
        );

        financialSchema.parse(result.analysis);

        assert.ok(
            result.evidence.annualReport.length +
            result.evidence.web.length > 0
        );


        // ==================================
        // STEP 4: DISPLAY RESULT
        // ==================================

        console.log(
            "\n========== FINANCIAL ANALYSIS ==========\n"
        );

        console.log(
            JSON.stringify(result, null, 2)
        );


        console.log(
            "\nFinancial Agent test successful!"
        );


    } catch (error) {

        console.error(

            "Financial Agent test failed:",

            error.message

        );

        process.exitCode = 1;

    }

}


testFinancialAgent();
