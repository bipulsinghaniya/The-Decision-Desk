import { z } from "zod";

export const verificationSchema = z.object({
  company: z.string(),

  agent: z.enum(["financial", "market", "news", "risk"]),

  claims: z
    .array(
      z.object({
        claim: z.string(),

        status: z.enum([
          "SUPPORTED",
          "UNSUPPORTED",
          "CONTRADICTED",
          "UNCERTAIN",
        ]),

        evidenceIds: z.array(z.string()),

        evidenceQuote: z.string(),

        reason: z.string(),
      })
    )
    .min(1),

  issues: z.array(
    z.object({
      category: z.enum([
        "FACTUAL",
        "NUMERICAL",
        "DATE",
        "SOURCE",
        "CONTRADICTION",
        "MISSING_INFORMATION",
      ]),

      severity: z.enum(["LOW", "MEDIUM", "HIGH"]),

      description: z.string(),
    })
  ),

  feedback: z.string(),

  summary: z.string(),
});
