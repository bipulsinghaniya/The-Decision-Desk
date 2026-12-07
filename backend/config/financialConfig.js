import YahooFinance from "yahoo-finance2";

const yahooFinance = new YahooFinance();

export const FINANCIAL_CONFIG = Object.freeze({
  provider: "YAHOO_FINANCE",
  cacheTTL: 5 * 60 * 1000,
  maxCacheEntries: 100,
  searchLimit: 10,
  requestTimeout: 15000,
});

export default yahooFinance;
