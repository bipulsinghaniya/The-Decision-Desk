import { z } from "zod";

const finiteNumberOrNull = z
  .number()
  .refine((val) => Number.isFinite(val), "Must be a finite number")
  .nullable();

const safeHttpUrlOrNull = z
  .string()
  .max(500)
  .refine((val) => {
    try {
      const parsed = new URL(val);
      return (
        (parsed.protocol === "https:" || parsed.protocol === "http:") &&
        !parsed.username &&
        !parsed.password
      );
    } catch {
      return false;
    }
  }, "Unsafe or invalid URL")
  .nullable();

const safeYahooSourceUrl = z
  .string()
  .max(500)
  .refine((val) => {
    try {
      const parsed = new URL(val);
      return (
        parsed.protocol === "https:" &&
        parsed.hostname === "finance.yahoo.com" &&
        !parsed.username &&
        !parsed.password
      );
    } catch {
      return false;
    }
  }, "Invalid Yahoo Finance source URL");

export const financialDataPayloadSchema = z.object({
  provider: z.literal("YAHOO_FINANCE"),
  symbol: z.string().trim().min(1).max(32),
  company: z.string().nullable(),
  exchange: z.string().nullable(),
  exchangeName: z.string().nullable(),
  currency: z.string().nullable(),
  financialCurrency: z.string().nullable(),
  sector: z.string().nullable(),
  industry: z.string().nullable(),
  website: safeHttpUrlOrNull,
  market: z.object({
    price: finiteNumberOrNull,
    previousClose: finiteNumberOrNull,
    marketCap: finiteNumberOrNull,
    changePercent: finiteNumberOrNull,
    volume: finiteNumberOrNull,
    fiftyTwoWeekHigh: finiteNumberOrNull,
    fiftyTwoWeekLow: finiteNumberOrNull,
    marketTime: z.string().nullable(),
    marketState: z.string().nullable(),
  }),
  financials: z.object({
    revenue: finiteNumberOrNull,
    netIncome: finiteNumberOrNull,
    totalDebt: finiteNumberOrNull,
    totalCash: finiteNumberOrNull,
    operatingCashFlow: finiteNumberOrNull,
    freeCashFlow: finiteNumberOrNull,
    revenueGrowth: finiteNumberOrNull,
    earningsGrowth: finiteNumberOrNull,
    profitMargin: finiteNumberOrNull,
    returnOnEquity: finiteNumberOrNull,
  }),
  valuation: z.object({
    trailingPE: finiteNumberOrNull,
    forwardPE: finiteNumberOrNull,
    trailingEPS: finiteNumberOrNull,
    priceToBook: finiteNumberOrNull,
    enterpriseValue: finiteNumberOrNull,
    enterpriseToRevenue: finiteNumberOrNull,
    enterpriseToEBITDA: finiteNumberOrNull,
    debtToEquity: finiteNumberOrNull,
  }),
  periods: z.object({
    mostRecentQuarter: z.string().nullable(),
    lastFiscalYearEnd: z.string().nullable(),
    metricPeriods: z.record(z.string(), z.string()),
  }),
  conventions: z.object({
    marketChangePercentUnit: z.literal("PERCENTAGE_POINTS"),
    growthAndMarginUnit: z.literal("FRACTIONAL_RATIO"),
    debtToEquityUnit: z.literal("RATIO_OR_PERCENT_PROVIDER_RAW"),
    marketDataDelayed: z.boolean(),
  }),
  source: z.object({
    title: z.literal("Yahoo Finance"),
    url: safeYahooSourceUrl,
  }),
  fetchedAt: z.string().min(1),
  independentlyVerified: z.literal(false),
  missingFields: z.array(z.string()),
});

export const financialDataResponseSchema = z.object({
  status: z.enum(["SUCCESS", "PARTIAL", "UNAVAILABLE"]),
  data: financialDataPayloadSchema.nullable(),
  limitations: z.array(z.string()),
});
