
import { Annotation } from "@langchain/langgraph";

export const ResearchState = Annotation.Root({

    // Company Information

    company: Annotation(),

    officialDomain: Annotation(),

    companyIdentity: Annotation({
        default: () => null,
        reducer: (previous, current) => current
    }),

    financialSnapshot: Annotation({
        default: () => null,
        reducer: (previous, current) => current
    }),

    // Testing Configuration

    maxChunks: Annotation({
        default: () => null,
        reducer: (previous, current) => current
    }),

    // RAG Document Information

    documentId: Annotation({
        default: () => null,
        reducer: (previous, current) => current
    }),

    documentInfo: Annotation({
        default: () => null,
        reducer: (previous, current) => current
    }),

    // Individual Agent Results

    financialAnalysis: Annotation({
        default: () => null,
        reducer: (previous, current) => current
    }),

    marketAnalysis: Annotation({
        default: () => null,
        reducer: (previous, current) => current
    }),

    newsAnalysis: Annotation({
        default: () => null,
        reducer: (previous, current) => current
    }),

    riskAnalysis: Annotation({
        default: () => null,
        reducer: (previous, current) => current
    }),

    // Agent Execution Attempts

    attempts: Annotation({

        default: () => ({
            financial: 0,
            market: 0,
            news: 0,
            risk: 0
        }),

        reducer: (previous, current) => ({
            ...previous,
            ...current
        })

    }),

    // Agent Execution Status

    agentStatus: Annotation({

        default: () => ({
            financial: "PENDING",
            market: "PENDING",
            news: "PENDING",
            risk: "PENDING"
        }),

        reducer: (previous, current) => ({
            ...previous,
            ...current
        })

    }),

    // Failed Agents

    failedAgents: Annotation({
        default: () => [],
        reducer: (previous, current) => current
    }),

    // Verification Results

    verificationResults: Annotation({
        default: () => ({}),
        reducer: (previous, current) => ({
            ...previous,
            ...current
        })
    }),

    retriedAgents: Annotation({
        default: () => [],
        reducer: (previous, current) => current
    }),

    retryHistory: Annotation({
        default: () => [],
        reducer: (previous, current) => [
            ...previous,
            ...current
        ]
    }),

    agentLimitations: Annotation({
        default: () => ({}),
        reducer: (previous, current) => ({
            ...previous,
            ...current
        })
    }),

    researchDate: Annotation({
        default: () => new Date()
            .toISOString()
            .slice(0, 10),
        reducer: (previous, current) => current
    }),

    // Errors

    errors: Annotation({
        default: () => [],
        reducer: (previous, current) => [
            ...previous,
            ...current
        ]
    }),

    // Research Limitations

    limitations: Annotation({
        default: () => [],
        reducer: (previous, current) => [
            ...new Set([
                ...previous,
                ...current
            ])
        ]
    }),

    // Final Research Report

    finalReport: Annotation({
        default: () => null,
        reducer: (previous, current) => current
    }),

    committeeStatus: Annotation({
        reducer: (_, value) => value,
        default: () => "PENDING"
    }),

    committeeMetadata: Annotation({
        reducer: (_, value) => value,
        default: () => null
    }),

    // Workflow Status

    status: Annotation({
        default: () => "PENDING",
        reducer: (previous, current) => current
    })

});
