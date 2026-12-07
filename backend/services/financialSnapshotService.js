import { discoverStock } from "./stockDiscoveryService.js";
import { getFinancialData } from "./financialDataService.js";

export function normalizeNumber(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null;
  }
  return value;
}

export async function resolveCompanyIdentity(
  company,
  officialDomain = null,
  { discoverFn = discoverStock, preferredExchange = null } = {}
) {
  const cleanCompany = String(company || "").trim();

  if (!cleanCompany) {
    return {
      companyName: null,
      officialDomain: officialDomain || null,
      symbol: null,
      exchange: null,
      currency: null,
      status: "NOT_FOUND",
      candidates: [],
    };
  }

  const discovery = await discoverFn(cleanCompany, {
    officialDomain,
    preferredExchange,
  });

  if (discovery?.status === "RESOLVED" && discovery.stock?.symbol) {
    return {
      companyName: discovery.stock.company || cleanCompany,
      officialDomain: officialDomain || null,
      symbol: discovery.stock.symbol,
      exchange:
        discovery.stock.exchangeName || discovery.stock.exchange || null,
      currency: discovery.stock.currency || null,
      status: "RESOLVED",
      candidates: discovery.candidates || [],
    };
  }

  return {
    companyName: cleanCompany,
    officialDomain: officialDomain || null,
    symbol: null,
    exchange: null,
    currency: null,
    status: discovery?.status || "NOT_FOUND",
    candidates: discovery?.candidates || [],
  };
}

export function buildFinancialSnapshot(financialResult, identity = null) {
  if (!financialResult || financialResult.status === "UNAVAILABLE" || !financialResult.data) {
    return null;
  }

  const d = financialResult.data;
  const m = d.market || {};
  const f = d.financials || {};
  const v = d.valuation || {};
  const periods = d.periods || {};

  const marketPeriod = periods.metricPeriods?.market || m.marketTime || "UNKNOWN";
  const fundamentalPeriod =
    periods.metricPeriods?.fundamentals ||
    periods.mostRecentQuarter ||
    periods.lastFiscalYearEnd ||
    "UNKNOWN";
  const valuationPeriod =
    periods.metricPeriods?.valuation || periods.mostRecentQuarter || "UNKNOWN";

  return {
    provider: d.provider || "YAHOO_FINANCE",
    companyName: d.company || identity?.companyName || null,
    symbol: d.symbol,
    exchange: d.exchangeName || d.exchange || identity?.exchange || null,
    currency: d.currency || identity?.currency || null,
    financialCurrency: d.financialCurrency || null,
    sector: d.sector || null,
    industry: d.industry || null,
    fetchedAt: d.fetchedAt || null,
    quote: {
      currentPrice: normalizeNumber(m.price),
      previousClose: normalizeNumber(m.previousClose),
      marketCap: normalizeNumber(m.marketCap),
      changePercent: normalizeNumber(m.changePercent),
      volume: normalizeNumber(m.volume),
      fiftyTwoWeekHigh: normalizeNumber(m.fiftyTwoWeekHigh),
      fiftyTwoWeekLow: normalizeNumber(m.fiftyTwoWeekLow),
      priceAsOf: m.marketTime || null,
      marketState: m.marketState || null,
    },
    valuation: {
      trailingPE: normalizeNumber(v.trailingPE),
      forwardPE: normalizeNumber(v.forwardPE),
      trailingEPS: normalizeNumber(v.trailingEPS),
      priceToBook: normalizeNumber(v.priceToBook),
      enterpriseValue: normalizeNumber(v.enterpriseValue),
      enterpriseToRevenue: normalizeNumber(v.enterpriseToRevenue),
      enterpriseToEbitda: normalizeNumber(v.enterpriseToEBITDA),
      debtToEquity: normalizeNumber(v.debtToEquity),
    },
    fundamentals: {
      totalRevenue: normalizeNumber(f.revenue),
      netIncome: normalizeNumber(f.netIncome),
      revenueGrowth: normalizeNumber(f.revenueGrowth),
      earningsGrowth: normalizeNumber(f.earningsGrowth),
      profitMargins: normalizeNumber(f.profitMargin),
      totalCash: normalizeNumber(f.totalCash),
      totalDebt: normalizeNumber(f.totalDebt),
      operatingCashflow: normalizeNumber(f.operatingCashFlow),
      freeCashflow: normalizeNumber(f.freeCashFlow),
      returnOnEquity: normalizeNumber(f.returnOnEquity),
    },
    reportingPeriods: {
      mostRecentQuarter: periods.mostRecentQuarter || null,
      lastFiscalYearEnd: periods.lastFiscalYearEnd || null,
      currentPrice: marketPeriod,
      previousClose: marketPeriod,
      marketCap: marketPeriod,
      changePercent: marketPeriod,
      volume: marketPeriod,
      fiftyTwoWeekHigh: marketPeriod,
      fiftyTwoWeekLow: marketPeriod,
      trailingPE: valuationPeriod,
      forwardPE: valuationPeriod,
      trailingEPS: valuationPeriod,
      priceToBook: valuationPeriod,
      enterpriseValue: valuationPeriod,
      enterpriseToRevenue: valuationPeriod,
      enterpriseToEbitda: valuationPeriod,
      debtToEquity: valuationPeriod,
      totalRevenue: fundamentalPeriod,
      netIncome: fundamentalPeriod,
      revenueGrowth: fundamentalPeriod,
      earningsGrowth: fundamentalPeriod,
      profitMargins: fundamentalPeriod,
      totalCash: fundamentalPeriod,
      totalDebt: fundamentalPeriod,
      operatingCashflow: fundamentalPeriod,
      freeCashflow: fundamentalPeriod,
      returnOnEquity: fundamentalPeriod,
    },
    sources: d.source ? [d.source] : [],
    limitations: Array.isArray(financialResult.limitations)
      ? financialResult.limitations
      : [],
  };
}

export function createFinancialSnapshotLoader(
  fetchSnapshot = async (identity) => {
    const res = await getFinancialData(identity.symbol);
    return buildFinancialSnapshot(res, identity);
  }
) {
  const pending = new Map();

  return async function loadSnapshot(identity) {
    if (!identity?.symbol) {
      return null;
    }

    const key = [identity.exchange || "", identity.symbol].join(":");

    if (!pending.has(key)) {
      pending.set(
        key,
        Promise.resolve()
          .then(() => fetchSnapshot(identity))
          .catch((error) => {
            pending.delete(key);
            throw error;
          })
      );
    }

    return pending.get(key);
  };
}
