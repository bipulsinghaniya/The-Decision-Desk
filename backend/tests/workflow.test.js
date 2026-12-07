
import assert from "node:assert/strict";

import {
    runResearchWorkflow,
    researchWorkflow
} from "../graph/workflow.js";

import {
    MAX_AGENT_ATTEMPTS,
    getFailedAgents,
    getRetryableAgents
} from "../services/retryService.js";


async function testWorkflow() {

    const startTime = Date.now();

    try {

        console.log(
            "\nStarting LangGraph Workflow Test...\n"
        );


        // ==================================
        // STEP 1: EXECUTE COMPLETE GRAPH
        // ==================================

        const result = await runResearchWorkflow({

            company: "Infosys",

            officialDomain: "infosys.com",

            maxChunks: 20

        });


        // ==================================
        // STEP 2: DISPLAY GRAPH STATE
        // ==================================

        console.log(
            "\n========== FINAL GRAPH STATE ==========\n"
        );

        console.log(
            "Company:",
            result.company
        );

        console.log(
            "Document ID:",
            result.documentId
        );

        console.log(
            "Workflow Status:",
            result.status
        );

        console.log(
            "\nAgent Status:"
        );

        console.log(
            result.agentStatus
        );

        console.log(
            "\nAgent Attempts:"
        );

        console.log(
            result.attempts
        );

        console.log(
            "\nFailed Agents:"
        );

        console.log(
            result.failedAgents
        );

        console.log(
            "\nLimitations:"
        );

        console.log(
            result.limitations
        );

        console.log(
            "\nErrors:"
        );

        console.log(
            result.errors
        );


        // ==================================
        // STEP 3: VALIDATE GRAPH EXECUTION
        // ==================================

        assert.equal(
            result.company,
            "Infosys"
        );

        assert.ok(
            ["COMPLETED", "PARTIAL", "FAILED"]
                .includes(result.status)
        );

        for (const agent of [
            "financial",
            "market",
            "news",
            "risk"
        ]) {
            assert.ok(
                Number.isInteger(
                    result.attempts[agent]
                )
            );

            assert.ok(
                result.attempts[agent] >= 1 &&
                result.attempts[agent] <= MAX_AGENT_ATTEMPTS
            );
        }

        assert.deepEqual(
            getRetryableAgents(result),
            []
        );

        assert.deepEqual(
            [...result.failedAgents].sort(),
            getFailedAgents(result).sort()
        );

        assert.equal(
            Object.keys(
                result.verificationResults
            ).length,
            4
        );

        const resultFields = {
            financial: "financialAnalysis",
            market: "marketAnalysis",
            news: "newsAnalysis",
            risk: "riskAnalysis"
        };

        for (const agent of Object.keys(resultFields)) {
            const verification =
                result.verificationResults[agent];

            assert.equal(
                typeof verification.verified,
                "boolean"
            );

            assert.ok(
                Number.isFinite(
                    verification.evidenceScore
                ) &&
                verification.evidenceScore >= 0 &&
                verification.evidenceScore <= 100
            );

            if (result.agentStatus[agent] === "FAILED") {
                assert.equal(
                    result[resultFields[agent]],
                    null
                );

                assert.equal(
                    verification.verified,
                    false
                );
            } else {
                assert.ok(
                    result[resultFields[agent]]
                );
            }

            const executionRetries = (
                result.retryHistory || []
            ).filter(entry =>
                entry.agent === agent &&
                entry.stage === "EXECUTION"
            );

            assert.equal(
                executionRetries.length,
                result.attempts[agent] - 1
            );
        }

        const verifiedCount = Object.values(
            result.verificationResults
        ).filter(
            item => item.verified === true
        ).length;

        if (verifiedCount === 0) {
            assert.equal(
                result.status,
                "FAILED"
            );
        } else if (
            verifiedCount < 4 ||
            result.limitations.length > 0 ||
            Object.values(
                result.agentLimitations || {}
            ).some(items => items.length > 0) ||
            Object.values(
                result.agentStatus
            ).includes("PARTIAL")
        ) {
            assert.equal(
                result.status,
                "PARTIAL"
            );
        } else {
            assert.equal(
                result.status,
                "COMPLETED"
            );
        }

        console.log(
            "\n========== RETRY HISTORY ==========\n"
        );

        console.table(
            result.retryHistory || []
        );

        console.log(
            "\n========== FINAL ATTEMPTS ==========\n"
        );

        console.table(result.attempts);

        console.log(
            "\n========== AGENT LIMITATIONS ==========\n"
        );

        console.log(result.agentLimitations);

        console.log(
            "\n========== FINAL VERIFICATION ==========\n"
        );

        console.table(
            Object.entries(
                result.verificationResults
            ).map(([agent, verification]) => ({
                agent,
                verified: verification.verified,
                score: verification.evidenceScore,
                failureType:
                    verification.failureType || null,
                attempts: result.attempts[agent]
            }))
        );

        console.log(
            "\n========== VERIFICATION RESULTS ==========\n"
        );

        for (
            const [agent, verification] of
            Object.entries(result.verificationResults)
        ) {
            console.log({
                agent,
                verified: verification.verified,
                evidenceScore: verification.evidenceScore,
                issues: verification.issues,
                feedback: verification.feedback
            });
        }


        console.log(
            "\n========== COMMITTEE REPORT ==========\n"
        );

        console.log("Committee Status:", result.committeeStatus);
        console.log("Committee Metadata:", {
            verifiedAgents: result.committeeMetadata?.verifiedAgents,
            excludedAgents: result.committeeMetadata?.excludedAgents,
            supportedClaimCount: result.committeeMetadata?.supportedClaimCount,
            usedLLM: result.committeeMetadata?.usedLLM,
            sampleReport: result.committeeMetadata?.sampleReport
        });
        console.log("Final Report:", result.finalReport);

        assert.ok(
            ["INSUFFICIENT_DATA", "FAILED"].includes(result.committeeStatus)
        );
        assert.ok(result.finalReport);
        assert.equal(result.finalReport.verdict, "INSUFFICIENT DATA");

        // ==================================
        // STEP 4: DISPLAY AGENT SUMMARIES
        // ==================================

        const agents = [

            {
                name: "Financial",
                result: result.financialAnalysis
            },

            {
                name: "Market",
                result: result.marketAnalysis
            },

            {
                name: "News",
                result: result.newsAnalysis
            },

            {
                name: "Risk",
                result: result.riskAnalysis
            }

        ];

        for (const agent of agents) {

            console.log(
                `\n========== ${agent.name.toUpperCase()} SUMMARY ==========\n`
            );

            console.log(
                agent.result?.analysis?.summary
            );

        }


        // ==================================
        // STEP 5: DISPLAY GRAPH STRUCTURE
        // ==================================

        const graph =
            await researchWorkflow.getGraphAsync();

        console.log(
            "\n========== GRAPH STRUCTURE ==========\n"
        );

        console.log(
            graph.drawMermaid()
        );


        // ==================================
        // STEP 6: EXECUTION TIME
        // ==================================

        const executionTime = (

            (Date.now() - startTime) / 1000

        ).toFixed(2);

        console.log(
            "\nExecution Time:",
            executionTime,
            "seconds"
        );

        console.log(
            "\nLangGraph Workflow Test Successful!"
        );

    } catch (error) {

        console.error(
            "\nLangGraph Workflow Test Failed:",
            error.message
        );

        console.error(error.stack);

        process.exitCode = 1;

    }

}


testWorkflow();
