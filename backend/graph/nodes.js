
import {
    prepareCompanyDocuments
} from "../rag/ragService.js";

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
    verifyAgentResult
} from "../services/verificationService.js";

import {
    retryFailedAgents,
    reverifyRetriedAgents,
    getFailedAgents
} from "../services/retryService.js";

import {
    runCommitteeAgent,
    createInsufficientDataReport
} from "../agents/committeeAgent.js";

import {
    resolveCompanyIdentity,
    createFinancialSnapshotLoader
} from "../services/financialSnapshotService.js";

import {
    buildCommitteeEvidence
} from "../services/committeeEvidenceService.js";

import {
    fetchValuationBenchmark
} from "../services/valuationAssessmentService.js";

import {
    emitProgress
} from "./progress.js";


// ==========================================
// 1. DOCUMENT PREPARATION NODE
// ==========================================

export async function prepareDocumentsNode(state, config) {

    console.log(
        `[LangGraph] Preparing documents for ${state.company}`
    );

    const extraLimitations = [];
    let companyIdentity = state.companyIdentity || null;
    let financialSnapshot = state.financialSnapshot || null;

    if (!companyIdentity) {
        emitProgress(config, "STOCK_DISCOVERY_STARTED");
        try {
            companyIdentity = await resolveCompanyIdentity(
                state.company,
                state.officialDomain
            );
            if (companyIdentity?.status === "RESOLVED" && companyIdentity.symbol) {
                emitProgress(config, "STOCK_DISCOVERY_COMPLETED", {
                    symbol: companyIdentity.symbol,
                    currency: companyIdentity.currency || undefined
                });
            } else {
                emitProgress(config, "STOCK_DISCOVERY_FAILED");
                extraLimitations.push(
                    "Stock exchange symbol could not be uniquely resolved; continuing with annual report and web research."
                );
            }
        } catch (stockErr) {
            console.warn(
                "[LangGraph] Stock discovery failed:",
                stockErr?.message || "UnknownError"
            );
            emitProgress(config, "STOCK_DISCOVERY_FAILED");
            extraLimitations.push(
                "Stock exchange symbol lookup failed; continuing with annual report and web research."
            );
        }
    }

    if (companyIdentity?.symbol && !financialSnapshot) {
        emitProgress(config, "FINANCIAL_DATA_FETCHING", {
            symbol: companyIdentity.symbol
        });
        try {
            const loadSnapshot = createFinancialSnapshotLoader();
            financialSnapshot = await loadSnapshot(companyIdentity);
            if (financialSnapshot?.symbol) {
                const metricGroups = [
                    financialSnapshot.quote,
                    financialSnapshot.valuation,
                    financialSnapshot.fundamentals
                ];
                const availableMetricCount = metricGroups.reduce(
                    (acc, grp) =>
                        acc +
                        Object.values(grp || {}).filter(
                            (v) => typeof v === "number" && Number.isFinite(v)
                        ).length,
                    0
                );
                emitProgress(config, "FINANCIAL_DATA_READY", {
                    symbol: financialSnapshot.symbol,
                    currency: financialSnapshot.currency || undefined,
                    availableMetricCount
                });
            } else {
                emitProgress(config, "FINANCIAL_DATA_UNAVAILABLE", {
                    symbol: companyIdentity.symbol
                });
                extraLimitations.push(
                    "Structured Yahoo Finance market and fundamental data is unavailable."
                );
            }
        } catch (finErr) {
            console.warn(
                "[LangGraph] Financial snapshot fetch failed:",
                finErr?.message || "UnknownError"
            );
            emitProgress(config, "FINANCIAL_DATA_UNAVAILABLE", {
                symbol: companyIdentity.symbol
            });
            extraLimitations.push(
                "Structured Yahoo Finance market and fundamental data is unavailable."
            );
        }
    }

    emitProgress(config, "DOCUMENT_PREPARING");

    try {

        const options = state.maxChunks
            ? { maxChunks: state.maxChunks }
            : {};

        const report = await prepareCompanyDocuments(

            state.company,

            state.officialDomain,

            options

        );

        const limitations = [...extraLimitations];

        const isSample = Boolean(
            report.sample || state.maxChunks != null
        );

        if (isSample) {

            limitations.push(
                "Only sample annual report chunks are indexed."
            );

        }

        emitProgress(config, "DOCUMENT_READY", {
            sample: isSample
        });

        return {

            companyIdentity,

            financialSnapshot,

            documentId: report.documentId,

            documentInfo: report,

            limitations,

            status: "RESEARCHING"

        };

    } catch (error) {

        console.error(
            "[LangGraph] Document preparation failed:",
            error.message
        );

        emitProgress(config, "DOCUMENT_FAILED");

        // Continue with web research if RAG fails

        return {

            companyIdentity,

            financialSnapshot,

            documentId: null,

            documentInfo: null,

            status: "RESEARCHING",

            errors: [
                {
                    node: "prepareDocuments",
                    message: error.message
                }
            ],

            limitations: [
                ...extraLimitations,
                "Annual report evidence is unavailable."
            ]

        };

    }

}


// ==========================================
// 2. COMMON AGENT EXECUTION FUNCTION
// ==========================================

async function executeAgentNode({

    state,
    config,
    agentName,
    resultField,
    execute

}) {

    const attempt =
        (state.attempts[agentName] || 0) + 1;

    console.log(
        `[LangGraph] ${agentName} node - Attempt ${attempt}`
    );

    emitProgress(config, "AGENT_STARTED", {
        agent: agentName,
        attempt
    });

    try {

        const result = await execute();

        if (
            !result ||
            !result.analysis ||
            !["SUCCESS", "PARTIAL"].includes(result.status)
        ) {

            throw new Error(
                "Invalid agent response"
            );

        }

        emitProgress(config, "AGENT_COMPLETED", {
            agent: agentName,
            attempt,
            status: result.status
        });

        return {

            [resultField]: result,

            attempts: {
                [agentName]: attempt
            },

            agentStatus: {
                [agentName]: result.status
            },

            agentLimitations: {
                [agentName]: result.limitations || []
            }

        };

    } catch (error) {

        console.error(
            `[LangGraph] ${agentName} failed:`,
            error.message
        );

        emitProgress(config, "AGENT_FAILED", {
            agent: agentName,
            attempt
        });

        return {

            [resultField]: null,

            attempts: {
                [agentName]: attempt
            },

            agentStatus: {
                [agentName]: "FAILED"
            },

            agentLimitations: {
                [agentName]: ["Agent execution failed."]
            },

            errors: [
                {
                    agent: agentName,
                    attempt,
                    message: error.message
                }
            ]

        };

    }

}


// ==========================================
// 3. FINANCIAL NODE
// ==========================================

export async function financialNode(state, config) {

    return executeAgentNode({

        state,
        config,

        agentName: "financial",

        resultField: "financialAnalysis",

        execute: () => runFinancialAgent(

            state.company,

            state.documentId,

            {
                financialSnapshot: state.financialSnapshot,
                researchDate: state.researchDate,
                attempt: (state.attempts?.financial || 0) + 1
            }

        )

    });

}


// ==========================================
// 4. MARKET NODE
// ==========================================

export async function marketNode(state, config) {

    return executeAgentNode({

        state,
        config,

        agentName: "market",

        resultField: "marketAnalysis",

        execute: () => runMarketAgent(

            state.company,

            state.documentId

        )

    });

}


// ==========================================
// 5. NEWS NODE
// ==========================================

export async function newsNode(state, config) {

    return executeAgentNode({

        state,
        config,

        agentName: "news",

        resultField: "newsAnalysis",

        execute: () => runNewsAgent(

            state.company,

            {
                researchDate: state.researchDate,
                attempt: 1
            }

        )

    });

}


// ==========================================
// 6. RISK NODE
// ==========================================

export async function riskNode(state, config) {

    return executeAgentNode({

        state,
        config,

        agentName: "risk",

        resultField: "riskAnalysis",

        execute: () => runRiskAgent(

            state.company,

            state.documentId

        )

    });

}


// ==========================================
// 7. COLLECT AGENT RESULTS
// ==========================================

export async function collectResultsNode(state) {

    console.log(
        "[LangGraph] Collecting agent results..."
    );

    const agentNames = [

        "financial",

        "market",

        "news",

        "risk"

    ];

    const failedAgents = agentNames.filter(

        agent => state.agentStatus[agent] === "FAILED"

    );

    return {

        failedAgents,

        status: "AGENTS_COLLECTED"

    };

}


// ==========================================
// 8. EVIDENCE VERIFICATION NODE
// ==========================================

export async function verificationNode(state, config) {

    console.log(
        "[LangGraph] Starting evidence verification..."
    );

    const agents = [

        {
            name: "financial",
            result: state.financialAnalysis
        },

        {
            name: "market",
            result: state.marketAnalysis
        },

        {
            name: "news",
            result: state.newsAnalysis
        },

        {
            name: "risk",
            result: state.riskAnalysis
        }

    ];

    const researchDate =
        state.researchDate ||
        new Date().toISOString().slice(0, 10);

    const results = await Promise.allSettled(

        agents.map(async agent => {

            const attempt = state.attempts?.[agent.name] || 1;

            emitProgress(config, "VERIFICATION_STARTED", {
                agent: agent.name,
                attempt
            });

            if (!agent.result) {

                emitProgress(config, "VERIFICATION_FAILED", {
                    agent: agent.name,
                    attempt,
                    verified: false
                });

                throw new Error(
                    "Agent result is unavailable"
                );

            }

            try {

                const verification = await verifyAgentResult(

                    agent.result,

                    {

                        expectedCompany: state.company,

                        researchDate

                    }

                );

                emitProgress(
                    config,
                    verification.verified
                        ? "VERIFICATION_PASSED"
                        : "VERIFICATION_FAILED",
                    {
                        agent: agent.name,
                        attempt,
                        verified: verification.verified,
                        evidenceScore: verification.evidenceScore
                    }
                );

                return verification;

            } catch (error) {

                emitProgress(config, "VERIFICATION_FAILED", {
                    agent: agent.name,
                    attempt,
                    verified: false
                });

                throw error;

            }

        })

    );

    const verificationResults = {};

    const failedAgents = [];

    const errors = [];

    for (let i = 0; i < agents.length; i++) {

        const agent = agents[i];

        const result = results[i];

        if (result.status === "fulfilled") {

            verificationResults[agent.name] = {

                ...result.value,

                failureType:
                    result.value.verified
                        ? null
                        : "EVIDENCE_REJECTED"

            };

            if (!result.value.verified) {

                failedAgents.push(agent.name);

            }

        } else {

            failedAgents.push(agent.name);

            verificationResults[agent.name] = {

                agent: agent.name,

                verified: false,

                evidenceScore: 0,

                claims: [],

                issues: [],

                feedback:
                    result.reason?.message ||
                    "Verification execution failed",

                summary:
                    "Verification unavailable",

                failureType:
                    agent.result
                        ? "VERIFICATION_ERROR"
                        : "EXECUTION_ERROR"

            };

            errors.push({

                node: "verification",

                agent: agent.name,

                message:
                    result.reason?.message ||
                    "Verification failed"

            });

        }

    }

    console.log(

        "[LangGraph] Verification failed agents:",

        failedAgents

    );

    return {

        verificationResults,

        failedAgents,

        errors,

        status: "VERIFICATION_COMPLETED"

    };

}


export async function retryNode(state, config) {

    console.log(
        "[LangGraph] Starting targeted retry..."
    );

    return retryFailedAgents(state, {
        onProgress: config?.configurable?.onProgress
    });

}


export async function reverificationNode(state, config) {

    console.log(
        "[LangGraph] Rechecking retried agents..."
    );

    return reverifyRetriedAgents(state, {
        onProgress: config?.configurable?.onProgress
    });

}


export async function committeeNode(state, config) {

    console.log(
        "[Graph] Investment Committee started"
    );

    emitProgress(config, "COMMITTEE_STARTED");

    try {

        let valuationBenchmark = null;
        let benchmarkGapReason = null;

        if (state.financialSnapshot?.symbol) {
            const benchmarkResult = await fetchValuationBenchmark(
                state.financialSnapshot
            );
            valuationBenchmark = benchmarkResult?.benchmark || null;
            benchmarkGapReason = benchmarkResult?.gapReason || null;
        }

        const result =
            await runCommitteeAgent(state, {
                valuationBenchmark,
                benchmarkGapReason
            });

        if (result.status === "FAILED") {
            emitProgress(config, "COMMITTEE_FAILED");
        } else if (result.usedLLM === false) {
            emitProgress(config, "COMMITTEE_SKIPPED", {
                status: result.status,
                usedLLM: false,
                supportedClaimCount: result.supportedClaimCount
            });
        } else {
            emitProgress(config, "COMMITTEE_COMPLETED", {
                status: result.status,
                usedLLM: true,
                supportedClaimCount: result.supportedClaimCount
            });
        }

        const {
            report,
            status,
            ...metadata
        } = result;

        const agentDiagnostics = {};
        for (const name of ["financial", "market", "news", "risk"]) {
            const agentRes = state[`${name}Analysis`];
            const ver = state.verificationResults?.[name];
            agentDiagnostics[name] = {
                status: state.agentStatus?.[name] || "SKIPPED",
                ragResults: agentRes?.evidence?.annualReport?.length || 0,
                webResults: agentRes?.evidence?.web?.length || 0,
                financialApiMetrics: agentRes?.evidence?.financialApi?.length || 0,
                verified: Boolean(ver?.verified),
                evidenceScore: ver?.evidenceScore ?? 0,
                supportedClaims: ver?.usableClaimCount ?? ver?.supportedClaims?.length ?? 0,
            };
        }

        console.log("[Research Diagnostics]", {
            company: state.company,
            symbol: state.companyIdentity?.symbol ?? null,
            annualReportStatus: state.documentInfo ? "SUCCESS" : "UNAVAILABLE",
            financialApiStatus: state.financialSnapshot ? "SUCCESS" : "UNAVAILABLE",
            agents: agentDiagnostics,
            verifiedAgents: result.verifiedAgents || [],
            partiallyUsableAgents: result.partiallyUsableAgents || [],
            supportedClaimCount: result.supportedClaimCount || 0,
            coverageLevel: result.coverageLevel || null,
            committeeStatus: status,
            businessOutlook: report?.businessAssessment?.outlook ?? null,
            valuationStatus: report?.valuationAssessment?.status ?? null,
            verdict: report?.verdict ?? null,
            eligibilityDiagnostics: result.eligibilityDiagnostics || null
        });

        return {

            finalReport: report,

            committeeStatus: status,

            committeeMetadata: metadata

        };

    } catch (error) {

        console.error(
            "[Graph] Investment Committee error:",
            error?.name || "UnknownError"
        );

        emitProgress(config, "COMMITTEE_FAILED");

        const fallbackEvidence = {

            company: state.company,

            researchDate: state.researchDate,

            verifiedAgents: [],

            excludedAgents: [
                "financial",
                "market",
                "news",
                "risk"
            ],

            claims: [],

            sources: [],

            sampleReport: Boolean(
                state.documentInfo?.sample ||
                state.documentId?.includes("-sample-") ||
                state.maxChunks != null
            ),

            limitations: state.limitations || []

        };

        return {

            finalReport: createInsufficientDataReport(
                fallbackEvidence,
                ["Committee execution encountered an unexpected error."]
            ),

            committeeStatus: "FAILED",

            committeeMetadata: {
                verifiedAgents: [],
                excludedAgents: fallbackEvidence.excludedAgents,
                supportedClaimCount: 0,
                usedLLM: false,
                sampleReport: fallbackEvidence.sampleReport,
                generatedAt: new Date().toISOString()
            }

        };

    }

}


// ==========================================
// 9. FINALIZE RESEARCH EXECUTION
// ==========================================

export function determineResearchStatus({
    verifiedAgents = [],
    usableClaims = [],
    failedAgents = [],
    hasPartialResults = false,
    hasAgentLimitations = false,
    hasDocumentLimitations = false,
    committeeStatus
}) {
    if (usableClaims.length === 0 && verifiedAgents.length === 0) {
        return "FAILED";
    }

    if (
        verifiedAgents.length < 4 ||
        failedAgents.length > 0 ||
        hasPartialResults ||
        hasAgentLimitations ||
        hasDocumentLimitations ||
        committeeStatus !== "COMPLETED"
    ) {
        return "PARTIAL";
    }

    return "COMPLETED";
}

export async function finalizeNode(state) {

    console.log(
        "[LangGraph] Finalizing research..."
    );

    const failedAgents =
        getFailedAgents(state);

    const verifiedAgents = [
        "financial",
        "market",
        "news",
        "risk"
    ].filter(
        agent => !failedAgents.includes(agent)
    );

    const usableClaims = Array.isArray(state.committeeMetadata?.evidence)
        ? state.committeeMetadata.evidence
        : buildCommitteeEvidence(state).claims;

    const hasPartialResults = Object.values(
        state.agentStatus || {}
    ).includes("PARTIAL");

    const hasAgentLimitations = Object.values(
        state.agentLimitations || {}
    ).some(
        limitations => limitations.length > 0
    );

    const hasDocumentLimitations =
        (state.limitations || []).length > 0;

    const status = determineResearchStatus({
        verifiedAgents,
        usableClaims,
        failedAgents,
        hasPartialResults,
        hasAgentLimitations,
        hasDocumentLimitations,
        committeeStatus: state.committeeStatus
    });

    console.log(
        "[LangGraph] Verified agents:",
        verifiedAgents
    );

    console.log(
        "[LangGraph] Unresolved failed agents:",
        failedAgents
    );

    console.log(
        "[LangGraph] Final status:",
        status
    );

    return {

        failedAgents,

        status

    };

}
