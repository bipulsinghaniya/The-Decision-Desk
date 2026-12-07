const METRIC_SPECS = [
  { key: "currentPrice", group: "quote", unit: "TRADING_CURRENCY", currencyKind: "trading" },
  { key: "previousClose", group: "quote", unit: "TRADING_CURRENCY", currencyKind: "trading" },
  { key: "marketCap", group: "quote", unit: "TRADING_CURRENCY", currencyKind: "trading" },
  { key: "changePercent", group: "quote", unit: "PERCENTAGE_POINTS", currencyKind: null },
  { key: "volume", group: "quote", unit: "SHARES", currencyKind: null },
  { key: "fiftyTwoWeekHigh", group: "quote", unit: "TRADING_CURRENCY", currencyKind: "trading" },
  { key: "fiftyTwoWeekLow", group: "quote", unit: "TRADING_CURRENCY", currencyKind: "trading" },
  { key: "trailingPE", group: "valuation", unit: "RATIO", currencyKind: null },
  { key: "forwardPE", group: "valuation", unit: "RATIO", currencyKind: null },
  { key: "trailingEPS", group: "valuation", unit: "TRADING_CURRENCY", currencyKind: "trading" },
  { key: "priceToBook", group: "valuation", unit: "RATIO", currencyKind: null },
  { key: "enterpriseValue", group: "valuation", unit: "TRADING_CURRENCY", currencyKind: "trading" },
  { key: "enterpriseToRevenue", group: "valuation", unit: "RATIO", currencyKind: null },
  { key: "enterpriseToEbitda", group: "valuation", unit: "RATIO", currencyKind: null },
  { key: "debtToEquity", group: "valuation", unit: "PROVIDER_RAW_RATIO_OR_PERCENT", currencyKind: null },
  { key: "totalRevenue", group: "fundamentals", unit: "FINANCIAL_CURRENCY", currencyKind: "financial" },
  { key: "netIncome", group: "fundamentals", unit: "FINANCIAL_CURRENCY", currencyKind: "financial" },
  { key: "revenueGrowth", group: "fundamentals", unit: "FRACTIONAL_RATIO", currencyKind: null },
  { key: "earningsGrowth", group: "fundamentals", unit: "FRACTIONAL_RATIO", currencyKind: null },
  { key: "profitMargins", group: "fundamentals", unit: "FRACTIONAL_RATIO", currencyKind: null },
  { key: "totalCash", group: "fundamentals", unit: "FINANCIAL_CURRENCY", currencyKind: "financial" },
  { key: "totalDebt", group: "fundamentals", unit: "FINANCIAL_CURRENCY", currencyKind: "financial" },
  { key: "operatingCashflow", group: "fundamentals", unit: "FINANCIAL_CURRENCY", currencyKind: "financial" },
  { key: "freeCashflow", group: "fundamentals", unit: "FINANCIAL_CURRENCY", currencyKind: "financial" },
  { key: "returnOnEquity", group: "fundamentals", unit: "FRACTIONAL_RATIO", currencyKind: null },
];

export function buildFinancialApiEvidence(snapshot) {
  if (!snapshot?.symbol) {
    return [];
  }

  const sourceUrl =
    `https://finance.yahoo.com/quote/` +
    encodeURIComponent(snapshot.symbol) +
    "/";

  const evidence = [];

  for (const spec of METRIC_SPECS) {
    const value = snapshot[spec.group]?.[spec.key];
    if (typeof value !== "number" || !Number.isFinite(value)) {
      continue;
    }

    const currency =
      spec.currencyKind === "trading"
        ? snapshot.currency ?? null
        : spec.currencyKind === "financial"
          ? snapshot.financialCurrency ?? snapshot.currency ?? null
          : null;

    const period = snapshot.reportingPeriods?.[spec.key] ?? "UNKNOWN";

    const payload = {
      symbol: snapshot.symbol,
      company: snapshot.companyName ?? null,
      metric: spec.key,
      value,
      unit: spec.unit,
      currency,
      period,
      priceAsOf: snapshot.quote?.priceAsOf ?? null,
      fetchedAt: snapshot.fetchedAt ?? null,
    };

    evidence.push({
      evidenceId: `FINAPI-${spec.key}`,
      type: "FINANCIAL_API",
      provider: snapshot.provider || "YAHOO_FINANCE",
      title: `${snapshot.symbol} — ${spec.key}`,
      url: sourceUrl,
      metric: spec.key,
      value,
      unit: spec.unit,
      currency,
      period,
      content: JSON.stringify(payload),
    });
  }

  return evidence;
}
