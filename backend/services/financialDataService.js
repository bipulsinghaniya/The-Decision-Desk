import yahooFinance, { FINANCIAL_CONFIG } from "../config/financialConfig.js";
import { financialDataResponseSchema } from "../schemas/financialDataSchema.js";

const productionCache = new Map();
const productionInFlight = new Map();

const SYMBOL_PATTERN = /^[A-Z0-9^.=_-]{1,24}$/i;

function safeNumber(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function safeText(value) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function safeIsoDate(value) {
  if (!value) return null;

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    const ms = value > 1e12 ? value : value * 1000;
    const date = new Date(ms);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }

  if (typeof value === "string") {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }

  return null;
}

function safeWebsiteUrl(value) {
  if (typeof value !== "string" || value.length > 500) {
    return null;
  }

  try {
    const parsed = new URL(value.trim());
    if (
      (parsed.protocol === "https:" || parsed.protocol === "http:") &&
      !parsed.username &&
      !parsed.password
    ) {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

function cloneResult(result) {
  return structuredClone(result);
}

function withTimeout(promise, timeoutMs, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => {
        const err = new Error(`${label} timed out`);
        err.code = "TIMEOUT";
        reject(err);
      }, timeoutMs)
    ),
  ]);
}

function classifyProviderError(error) {
  const status = error?.status || error?.statusCode || error?.response?.status;
  const message = String(error?.message || "").toLowerCase();

  if (error?.code === "TIMEOUT" || message.includes("timed out")) {
    return "Financial provider request timed out.";
  }
  if (status === 429 || message.includes("too many requests")) {
    return "Financial provider rate limit reached (HTTP 429).";
  }
  if (status === 401 || status === 403) {
    return `Financial provider access denied (HTTP ${status}).`;
  }
  if (status === 500 || status === 503) {
    return `Financial provider temporarily unavailable (HTTP ${status}).`;
  }
  return "Financial provider request failed.";
}

function setBoundedCache(cacheMap, key, value, nowMs, maxEntries) {
  if (cacheMap.has(key)) {
    cacheMap.delete(key);
  }
  while (cacheMap.size >= maxEntries) {
    const oldestKey = cacheMap.keys().next().value;
    cacheMap.delete(oldestKey);
  }
  cacheMap.set(key, { value: cloneResult(value), cachedAt: nowMs });
}

function normalizeProviderPayload(symbol, quoteRes, summaryRes, nowMs) {
  const limitations = new Set([
    "Provider data has not been independently verified.",
  ]);
  const missingFields = [];

  let quote = quoteRes.status === "fulfilled" ? quoteRes.value : null;
  const summary = summaryRes.status === "fulfilled" ? summaryRes.value : null;

  if (quoteRes.status === "rejected") {
    limitations.add(classifyProviderError(quoteRes.reason));
  }
  if (summaryRes.status === "rejected") {
    limitations.add(classifyProviderError(summaryRes.reason));
  }

  if (
    quote &&
    typeof quote.symbol === "string" &&
    quote.symbol.trim().toUpperCase() !== symbol
  ) {
    limitations.add("Returned quote symbol did not match requested symbol.");
    quote = null;
  }

  const assetProfile = summary?.assetProfile || null;
  const financialData = summary?.financialData || null;
  const keyStats = summary?.defaultKeyStatistics || null;
  const summaryDetail = summary?.summaryDetail || null;

  const hasQuote = Boolean(quote && typeof quote === "object");
  const hasSummary = Boolean(
    financialData || keyStats || summaryDetail || assetProfile
  );

  if (!hasQuote && !hasSummary) {
    limitations.add("No usable financial or market data was returned.");
    return {
      status: "UNAVAILABLE",
      data: null,
      limitations: [...limitations],
    };
  }

  const market = {
    price: safeNumber(
      quote?.regularMarketPrice ?? financialData?.currentPrice
    ),
    previousClose: safeNumber(
      quote?.regularMarketPreviousClose ?? summaryDetail?.previousClose
    ),
    marketCap: safeNumber(quote?.marketCap ?? summaryDetail?.marketCap),
    changePercent: safeNumber(quote?.regularMarketChangePercent),
    volume: safeNumber(quote?.regularMarketVolume ?? summaryDetail?.volume),
    fiftyTwoWeekHigh: safeNumber(
      quote?.fiftyTwoWeekHigh ?? summaryDetail?.fiftyTwoWeekHigh
    ),
    fiftyTwoWeekLow: safeNumber(
      quote?.fiftyTwoWeekLow ?? summaryDetail?.fiftyTwoWeekLow
    ),
    marketTime: safeIsoDate(quote?.regularMarketTime),
    marketState: safeText(quote?.marketState),
  };

  const financials = {
    revenue: safeNumber(financialData?.totalRevenue),
    netIncome: safeNumber(keyStats?.netIncomeToCommon),
    totalDebt: safeNumber(financialData?.totalDebt),
    totalCash: safeNumber(financialData?.totalCash),
    operatingCashFlow: safeNumber(financialData?.operatingCashflow),
    freeCashFlow: safeNumber(financialData?.freeCashflow),
    revenueGrowth: safeNumber(financialData?.revenueGrowth),
    earningsGrowth: safeNumber(financialData?.earningsGrowth),
    profitMargin: safeNumber(
      financialData?.profitMargins ?? keyStats?.profitMargins
    ),
    returnOnEquity: safeNumber(financialData?.returnOnEquity),
  };

  const valuation = {
    trailingPE: safeNumber(quote?.trailingPE ?? summaryDetail?.trailingPE),
    forwardPE: safeNumber(
      quote?.forwardPE ?? summaryDetail?.forwardPE ?? keyStats?.forwardPE
    ),
    trailingEPS: safeNumber(quote?.epsTrailingTwelveMonths ?? keyStats?.trailingEps),
    priceToBook: safeNumber(quote?.priceToBook ?? keyStats?.priceToBook),
    enterpriseValue: safeNumber(keyStats?.enterpriseValue),
    enterpriseToRevenue: safeNumber(keyStats?.enterpriseToRevenue),
    enterpriseToEBITDA: safeNumber(keyStats?.enterpriseToEbitda),
    debtToEquity: safeNumber(financialData?.debtToEquity),
  };

  const mostRecentQuarter = safeIsoDate(keyStats?.mostRecentQuarter);
  const lastFiscalYearEnd = safeIsoDate(keyStats?.lastFiscalYearEnd);

  for (const [groupName, group] of [
    ["market", market],
    ["financials", financials],
    ["valuation", valuation],
  ]) {
    for (const [field, val] of Object.entries(group)) {
      if (val === null) {
        missingFields.push(`${groupName}.${field}`);
      }
    }
  }

  if (!hasSummary || (!financials.revenue && !financials.freeCashFlow && !financials.totalDebt)) {
    limitations.add("Detailed financial fundamentals unavailable or incomplete.");
  }

  if (market.price === null) {
    limitations.add("Latest stock quote price unavailable.");
  } else {
    limitations.add("Market data may be delayed.");
  }

  const currency = safeText(quote?.currency ?? summaryDetail?.currency);
  const financialCurrency = safeText(financialData?.financialCurrency);

  if (currency && financialCurrency && currency !== financialCurrency) {
    limitations.add(
      `Trading currency (${currency}) differs from financial reporting currency (${financialCurrency}).`
    );
  }

  const hasMinimumMarket = market.price !== null || market.marketCap !== null;
  const hasMinimumFundamentals =
    financials.revenue !== null ||
    financials.netIncome !== null ||
    financials.freeCashFlow !== null;

  const status =
    hasMinimumMarket && hasMinimumFundamentals ? "SUCCESS" : "PARTIAL";

  const payload = {
    provider: FINANCIAL_CONFIG.provider,
    symbol,
    company: safeText(quote?.longName || quote?.shortName),
    exchange: safeText(quote?.exchange),
    exchangeName: safeText(quote?.fullExchangeName),
    currency,
    financialCurrency,
    sector: safeText(assetProfile?.sector),
    industry: safeText(assetProfile?.industry),
    website: safeWebsiteUrl(assetProfile?.website),
    market,
    financials,
    valuation,
    periods: {
      mostRecentQuarter,
      lastFiscalYearEnd,
      metricPeriods: {
        market: market.marketTime || "UNKNOWN",
        fundamentals: mostRecentQuarter || lastFiscalYearEnd || "UNKNOWN",
        valuation: mostRecentQuarter || "UNKNOWN",
      },
    },
    conventions: {
      marketChangePercentUnit: "PERCENTAGE_POINTS",
      growthAndMarginUnit: "FRACTIONAL_RATIO",
      debtToEquityUnit: "RATIO_OR_PERCENT_PROVIDER_RAW",
      marketDataDelayed: true,
    },
    source: {
      title: "Yahoo Finance",
      url: `https://finance.yahoo.com/quote/${encodeURIComponent(symbol)}/`,
    },
    fetchedAt: new Date(nowMs).toISOString(),
    independentlyVerified: false,
    missingFields,
  };

  const candidate = {
    status,
    data: payload,
    limitations: [...limitations],
  };

  const validated = financialDataResponseSchema.safeParse(candidate);
  if (!validated.success) {
    return {
      status: "UNAVAILABLE",
      data: null,
      limitations: [
        "Financial data failed schema validation.",
        "Provider data has not been independently verified.",
      ],
    };
  }

  return validated.data;
}

export async function getFinancialData(
  rawSymbol,
  {
    provider = yahooFinance,
    forceRefresh = false,
    timeoutMs = FINANCIAL_CONFIG.requestTimeout,
    cacheTTL = FINANCIAL_CONFIG.cacheTTL,
    maxCacheEntries = FINANCIAL_CONFIG.maxCacheEntries,
    cacheStore,
    inFlightStore,
    now = () => Date.now(),
  } = {}
) {
  const symbol = String(rawSymbol || "").trim().toUpperCase();

  if (!SYMBOL_PATTERN.test(symbol)) {
    return {
      status: "UNAVAILABLE",
      data: null,
      limitations: ["Invalid stock symbol."],
    };
  }

  const isDefaultProvider = provider === yahooFinance;
  const activeCache =
    cacheStore || (isDefaultProvider ? productionCache : new Map());
  const activeInFlight =
    inFlightStore || (isDefaultProvider ? productionInFlight : new Map());

  const currentMs = now();

  if (!forceRefresh) {
    const cached = activeCache.get(symbol);
    if (cached && currentMs - cached.cachedAt < cacheTTL) {
      return cloneResult(cached.value);
    }
    if (cached) {
      activeCache.delete(symbol);
    }
  }

  if (activeInFlight.has(symbol)) {
    const shared = await activeInFlight.get(symbol);
    return cloneResult(shared);
  }

  const pendingPromise = (async () => {
    const results = await Promise.allSettled([
      withTimeout(provider.quote(symbol), timeoutMs, "Yahoo Finance quote"),
      withTimeout(
        provider.quoteSummary(symbol, {
          modules: [
            "assetProfile",
            "financialData",
            "defaultKeyStatistics",
            "summaryDetail",
          ],
        }),
        timeoutMs,
        "Yahoo Finance quoteSummary"
      ),
    ]);

    const normalized = normalizeProviderPayload(
      symbol,
      results[0],
      results[1],
      now()
    );

    if (normalized.status !== "UNAVAILABLE") {
      setBoundedCache(activeCache, symbol, normalized, now(), maxCacheEntries);
    }

    return normalized;
  })();

  activeInFlight.set(symbol, pendingPromise);

  try {
    const result = await pendingPromise;
    return cloneResult(result);
  } finally {
    activeInFlight.delete(symbol);
  }
}

export function clearFinancialCacheForTests() {
  productionCache.clear();
  productionInFlight.clear();
}
