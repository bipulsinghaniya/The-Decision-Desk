
import { z } from "zod";

export const financialSchema = z.object({

    company: z.string()
        .describe("Name of the company"),

    revenueAnalysis: z.string()
        .describe("Analysis of company revenue and growth"),

    profitabilityAnalysis: z.string()
        .describe("Analysis of company profitability"),

    debtAnalysis: z.string()
        .describe("Analysis of debt and financial stability"),

    cashFlowAnalysis: z.string()
        .describe("Analysis of company cash flow"),

    strengths: z.array(z.string())
        .describe("Financial strengths of the company"),

    weaknesses: z.array(z.string())
        .describe("Financial weaknesses of the company"),

    missingInformation: z.array(z.string())
        .describe("Important financial information that is unavailable"),

    sources: z.array(z.string())
        .describe("Supporting sources provided in the research data"),

    summary: z.string()
        .describe("Overall financial analysis summary")

});


export const marketSchema = z.object({

    company: z.string(),

    marketPosition: z.string(),

    competitors: z.array(z.object({
        name: z.string(),
        analysis: z.string()
    })),

    competitiveAdvantages: z.array(z.string()),

    industryTrends: z.array(z.string()),

    opportunities: z.array(z.string()),

    challenges: z.array(z.string()),

    missingInformation: z.array(z.string()),

    sources: z.array(z.string()),

    summary: z.string()

});


export const newsSchema = z.object({

    company: z.string(),

    news: z.array(z.object({

        headline: z.string(),

        date: z.string()
            .describe("Publication date or Unknown"),

        sentiment: z.enum([
            "POSITIVE",
            "NEGATIVE",
            "NEUTRAL"
        ]),

        impact: z.string(),

        source: z.string()

    })),

    positiveDevelopments: z.array(z.string()),

    negativeDevelopments: z.array(z.string()),

    upcomingEvents: z.array(z.string()),

    missingInformation: z.array(z.string()),

    sources: z.array(z.string()),

    summary: z.string()

});


export const riskSchema = z.object({

    company: z.string(),

    risks: z.array(z.object({

        category: z.string(),

        description: z.string(),

        severity: z.enum([
            "LOW",
            "MEDIUM",
            "HIGH",
            "UNKNOWN"
        ]),

        impact: z.string(),

        mitigation: z.string(),

        source: z.string()

    })),

    overallRisk: z.enum([
        "LOW",
        "MEDIUM",
        "HIGH",
        "UNKNOWN"
    ]),

    missingInformation: z.array(z.string()),

    sources: z.array(z.string()),

    summary: z.string()

});


export const committeeSchema = z.object({

    company: z.string(),

    verdict: z.enum([
        "INVEST",
        "HOLD",
        "AVOID",
        "INSUFFICIENT DATA"
    ]),

    executiveSummary: z.string(),

    financialSummary: z.string(),

    marketSummary: z.string(),

    newsSummary: z.string(),

    riskSummary: z.string(),

    bullCase: z.array(z.string()),

    bearCase: z.array(z.string()),

    keyReasons: z.array(z.string()),

    limitations: z.array(z.string()),

    sources: z.array(z.string()),

    conclusion: z.string()

});

export const researchClaimSchema = z.object({
    claim: z.string(),
    category: z.enum(["FINANCIAL", "MARKET", "NEWS", "RISK", "VALUATION"]),
    claimType: z.enum(["FACT", "INTERPRETATION", "FORECAST"]),
    evidenceIds: z.array(z.string()).min(1),
    metric: z.string().optional(),
    numericValue: z.number().optional(),
    unit: z.string().optional(),
    currency: z.string().optional(),
    reportingPeriod: z.string().optional(),
});

export const upgradedFinancialSchema = financialSchema.extend({
    claims: z.array(researchClaimSchema),
});

export const upgradedMarketSchema = marketSchema.extend({
    claims: z.array(researchClaimSchema),
});

export const upgradedNewsSchema = newsSchema.extend({
    claims: z.array(researchClaimSchema),
});

export const upgradedRiskSchema = riskSchema.extend({
    claims: z.array(researchClaimSchema),
});

export const businessAssessmentSchema = z.object({
    outlook: z.enum(["POSITIVE", "NEUTRAL", "NEGATIVE", "UNKNOWN"]),
    summary: z.string(),
    strengths: z.array(z.string()),
    weaknesses: z.array(z.string()),
    supportingClaimIds: z.array(z.string()),
    limitations: z.array(z.string()),
});

export const valuationAssessmentSchema = z.object({
    status: z.enum(["ATTRACTIVE", "FAIR", "EXPENSIVE", "UNAVAILABLE"]),
    summary: z.string(),
    methodology: z.string(),
    supportingClaimIds: z.array(z.string()),
    limitations: z.array(z.string()),
});

export const dimensionRatingSchema = z.object({
    key: z.enum([
        "financialHealth",
        "marketPosition",
        "growthPotential",
        "recentDevelopments",
        "riskResilience",
    ]),
    score: z.number(),
    claimIds: z.array(z.string()),
    rationale: z.string(),
});

export const upgradedCommitteeSchema = committeeSchema.extend({
    businessAssessment: businessAssessmentSchema,
    valuationAssessment: valuationAssessmentSchema,
    verdictRationale: z.string(),
    evidenceCoverage: z.enum(["STRONG", "MODERATE", "LIMITED", "NONE"]),
    dimensionRatings: z.array(dimensionRatingSchema).optional(),
});