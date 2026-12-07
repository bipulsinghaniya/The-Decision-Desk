
import assert from "node:assert/strict";

import {
    runFinancialAgent
} from "../agents/financialAgent.js";

import {
    runMarketAgent
} from "../agents/marketAgent.js";

import {
    runNewsAgent
} from "../agents/newsAgent.js";

import {
    runRiskAgent
} from "../agents/riskAgent.js";

import {
    prepareCompanyDocuments
} from "../rag/ragService.js";

import {

    financialSchema,

    marketSchema,

    newsSchema,

    riskSchema

} from "../schemas/researchSchema.js";


async function testAllAgents() {

    const startTime = Date.now();

    try {

        console.log(
            "Starting Multi-Agent Research Test..."
        );


        const company = "Infosys";

        const officialDomain = "infosys.com";


        // STEP 1: PREPARE DOCUMENTS ONCE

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


        const documentId = report.documentId;


        // STEP 2: DEFINE AGENTS

        const agents = [

            {

                name: "financial",

                schema: financialSchema,

                execute: () =>
                    runFinancialAgent(
                        company,
                        documentId
                    )

            },

            {

                name: "market",

                schema: marketSchema,

                execute: () =>
                    runMarketAgent(
                        company,
                        documentId
                    )

            },

            {

                name: "news",

                schema: newsSchema,

                execute: () =>
                    runNewsAgent(company)

            },

            {

                name: "risk",

                schema: riskSchema,

                execute: () =>
                    runRiskAgent(
                        company,
                        documentId
                    )

            }

        ];


        // STEP 3: EXECUTE ALL AGENTS IN PARALLEL

        console.log(
            "\nExecuting all four agents in parallel...\n"
        );


        const results =
            await Promise.allSettled(

                agents.map(
                    agent => agent.execute()
                )

            );


        // STEP 4: VALIDATE INDIVIDUAL RESULTS

        let passed = 0;

        let failed = 0;

        let partial = 0;


        for (
            let i = 0;
            i < results.length;
            i++
        ) {

            const result = results[i];

            const agent = agents[i];


            console.log(

                `\n========== ${agent.name.toUpperCase()} AGENT ==========\n`

            );


            if (result.status === "rejected") {

                failed++;

                console.error(
                    "Agent execution failed:",
                    result.reason?.message ||
                    result.reason
                );

                continue;

            }


            try {

                const output = result.value;


                assert.equal(
                    output.agent,
                    agent.name
                );


                assert.equal(
                    output.company,
                    company
                );


                assert.ok(

                    ["SUCCESS", "PARTIAL"]
                        .includes(output.status)

                );


                agent.schema.parse(
                    output.analysis
                );


                assert.ok(

                    output.evidence.annualReport.length +

                    output.evidence.web.length > 0

                );


                if (agent.name === "news") {

                    assert.equal(
                        output.evidence.annualReport.length,
                        0
                    );

                }


                console.log(
                    JSON.stringify(output, null, 2)
                );


                passed++;


                if (output.status === "PARTIAL") {

                    partial++;

                }


                console.log(
                    `\n${agent.name} Agent test passed!`
                );


            } catch (error) {

                failed++;

                console.error(
                    "Validation failed:",
                    error.message
                );

            }

        }


        // STEP 5: FINAL TEST SUMMARY

        const executionTime =

            ((Date.now() - startTime) / 1000)
                .toFixed(2);


        console.log(
            "\n========== TEST SUMMARY =========="
        );


        console.log("Total Agents:", agents.length);

        console.log("Passed:", passed);

        console.log("Failed:", failed);

        console.log("Partial Results:", partial);

        console.log(
            "Execution Time:",
            executionTime,
            "seconds"
        );


        assert.equal(
            passed,
            agents.length,
            "One or more agents failed"
        );


        console.log(
            "\nAll Agents Test Successful!"
        );


    } catch (error) {

        console.error(

            "Multi-Agent test failed:",

            error.message

        );

        process.exitCode = 1;

    }

}


testAllAgents();
