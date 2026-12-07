import { z } from "zod";

export const researchRequestSchema = z
  .object({
    company: z
      .string()
      .trim()
      .min(2, "Company name is required")
      .max(120, "Company name is too long"),
  })
  .strict();
