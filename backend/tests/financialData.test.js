import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { discoverStock, normalizeName } from "../services/stockDiscoveryService.js";
import { getFinancialData } from "../services/financialDataService.js";

function createMockProvider(overrides = {}) {
  return {
    async search() {
      return {
        quotes: [
          {
            symbol: "NVDA",
            quoteType: "EQUITY",
            longname: "NVIDIA Corporation",
            shortname: "NVIDIA Corp",
            exchange: "NMS",
            exchDisp: "NASDAQ",
            currency: "USD",
          },
        ],
      };
    },
    async quote(symbol) {
      return {
        symbol,
        longName: "NVIDIA Corporation",
        exchange: "NMS",
        fullExchangeName: "NasdaqGS",
        currency: "USD",
        regularMarketPrice: 150,
        regularMarketPreviousClose: 148,
        regularMarketChangePercent: 1.35,
        regularMarketVolume: 42000000,
        fiftyTwoWeekHigh: 160,
        fiftyTwoWeekLow: 90,
        regularMarketTime: new Date("2026-12-01T21:00:00.000Z"),
        marketState: "CLOSED",
        marketCap: 3000000000000,
        trailingPE: 35,
        forwardPE: 28,
        epsTrailingTwelveMonths: 4.2,
        priceToBook: 40,
      };
    },
    async quoteSummary() {
      return {
        assetProfile: {
          sector: "Technology",
          industry: "Semiconductors",
          website: "https://www.nvidia.com",
        },
        financialData: {
          totalRevenue: 100000000000,
          totalDebt: 10000000000,
          totalCash: 30000000000,
          operatingCashflow: 45000000000,
          freeCashflow: 20000000000,
          revenueGrowth: 0.78,
          earningsGrowth: 0.92,
          profitMargins: 0.55,
          returnOnEquity: 0.85,
          debtToEquity: 15.2,
          financialCurrency: "USD",
        },
        defaultKeyStatistics: {
          netIncomeToCommon: 40000000000,
          enterpriseValue: 2980000000000,
          enterpriseToRevenue: 29.8,
          enterpriseToEbitda: 48.5,
          mostRecentQuarter: new Date("2026-10-27T00:00:00.000Z"),
          lastFiscalYearEnd: new Date("2026-01-26T00:00:00.000Z"),
        },
        summaryDetail: {
          currency: "USD",
        },
      };
    },
    ...overrides,
  };
}

describe("Dedicated Financial API Integration (Offline)", () => {
  it("1-2. Resolves NVIDIA with normalized company name matching", async () => {
    assert.equal(normalizeName("NVIDIA Corporation"), "nvidia");
    assert.equal(normalizeName("Infosys Limited"), "infosys");

    const res = await discoverStock("NVIDIA", { provider: createMockProvider() });
    assert.equal(res.status, "RESOLVED");
    assert.equal(res.stock.symbol, "NVDA");
    assert.equal(res.stock.exchange, "NMS");
  });

  it("3-4. Rejects unknown companies and non-equity instruments", async () => {
    const unknown = await discoverStock("   ", { provider: createMockProvider() });
    assert.equal(unknown.status, "NOT_FOUND");

    const nonEquity = await discoverStock("S&P 500", {
      provider: createMockProvider({
        async search() {
          return {
            quotes: [
              { symbol: "^GSPC", quoteType: "INDEX", longname: "S&P 500" },
              { symbol: "SPY", quoteType: "ETF", longname: "SPDR S&P 500 ETF Trust" },
            ],
          };
        },
      }),
    });
    assert.equal(nonEquity.status, "NOT_FOUND");
  });

  it("5-7. Returns AMBIGUOUS for competing companies, multiple exchange listings, and ADR vs domestic", async () => {
    const multiEntity = await discoverStock("Apex", {
      provider: createMockProvider({
        async search() {
          return {
            quotes: [
              { symbol: "APX1", quoteType: "EQUITY", longname: "Apex Corp", exchange: "NYQ" },
              { symbol: "APX2", quoteType: "EQUITY", longname: "Apex Inc", exchange: "NMS" },
            ],
          };
        },
      }),
    });
    assert.equal(multiEntity.status, "AMBIGUOUS");
    assert.equal(multiEntity.stock, null);

    const multiExchange = await discoverStock("Infosys", {
      provider: createMockProvider({
        async search() {
          return {
            quotes: [
              { symbol: "INFY.NS", quoteType: "EQUITY", longname: "Infosys Limited", exchange: "NSI", currency: "INR" },
              { symbol: "INFY.BO", quoteType: "EQUITY", longname: "Infosys Limited", exchange: "BSE", currency: "INR" },
            ],
          };
        },
      }),
    });
    assert.equal(multiExchange.status, "AMBIGUOUS");
    assert.equal(multiExchange.candidates.length, 2);

    const adrVsDomestic = await discoverStock("Infosys", {
      provider: createMockProvider({
        async search() {
          return {
            quotes: [
              { symbol: "INFY.NS", quoteType: "EQUITY", longname: "Infosys Limited", exchange: "NSI", currency: "INR" },
              { symbol: "INFY", quoteType: "EQUITY", longname: "Infosys Limited ADR", exchange: "NYQ", currency: "USD" },
            ],
          };
        },
      }),
    });
    assert.equal(adrVsDomestic.status, "AMBIGUOUS");
    assert.ok(adrVsDomestic.candidates.some((c) => c.listingType === "ADR"));
  });

  it("8-9. Rejects invalid stock symbols and quote identity mismatches", async () => {
    const invalid = await getFinancialData("BAD SYMBOL!!", {
      provider: createMockProvider(),
    });
    assert.equal(invalid.status, "UNAVAILABLE");

    const mismatch = await getFinancialData("NVDA", {
      provider: createMockProvider({
        async quote() {
          return { symbol: "MSFT", regularMarketPrice: 400 };
        },
        async quoteSummary() {
          return {};
        },
      }),
    });
    assert.equal(mismatch.status, "UNAVAILABLE");
    assert.ok(mismatch.limitations.some((l) => l.includes("did not match")));
  });

  it("10-15, 25. Normalizes metrics, keeps missing as null, rejects NaN/Infinity, preserves currencies/periods/conventions and independentlyVerified=false", async () => {
    const res = await getFinancialData("NVDA", {
      provider: createMockProvider({
        async quote(symbol) {
          return {
            symbol,
            longName: "NVIDIA Corporation",
            currency: "USD",
            regularMarketPrice: 150,
            regularMarketChangePercent: 1.5,
            trailingPE: Number.NaN,
            forwardPE: Infinity,
            regularMarketTime: new Date("2026-12-01T21:00:00.000Z"),
          };
        },
        async quoteSummary() {
          return {
            financialData: {
              totalRevenue: 100000000000,
              profitMargins: 0.55,
              financialCurrency: "INR",
            },
            defaultKeyStatistics: {
              mostRecentQuarter: new Date("2026-10-27T00:00:00.000Z"),
            },
          };
        },
      }),
    });

    assert.equal(res.status, "SUCCESS");
    assert.equal(res.data.independentlyVerified, false);
    assert.equal(res.data.currency, "USD");
    assert.equal(res.data.financialCurrency, "INR");
    assert.equal(res.data.valuation.trailingPE, null);
    assert.equal(res.data.valuation.forwardPE, null);
    assert.equal(res.data.financials.totalDebt, null);
    assert.equal(res.data.financials.profitMargin, 0.55);
    assert.equal(res.data.conventions.marketChangePercentUnit, "PERCENTAGE_POINTS");
    assert.equal(res.data.conventions.growthAndMarginUnit, "FRACTIONAL_RATIO");
    assert.equal(res.data.periods.mostRecentQuarter, "2026-10-27T00:00:00.000Z");
    assert.equal(res.data.periods.lastFiscalYearEnd, null);
    assert.ok(res.limitations.some((l) => l.includes("differs from financial reporting currency")));
  });

  it("16-18. Handles missing summary (PARTIAL), complete provider failure, and HTTP 429 rate limits", async () => {
    const partial = await getFinancialData("NVDA", {
      provider: createMockProvider({
        async quoteSummary() {
          throw new Error("Summary unavailable");
        },
      }),
    });
    assert.equal(partial.status, "PARTIAL");
    assert.equal(partial.data.market.price, 150);

    const err429 = new Error("Too Many Requests");
    err429.status = 429;
    const rateLimited = await getFinancialData("NVDA", {
      provider: createMockProvider({
        async quote() {
          throw err429;
        },
        async quoteSummary() {
          throw err429;
        },
      }),
    });
    assert.equal(rateLimited.status, "UNAVAILABLE");
    assert.ok(rateLimited.limitations.some((l) => l.includes("429")));
  });

  it("19-24. Cache hit, TTL expiration, bounded capacity, concurrent deduplication, forceRefresh, and failure non-caching", async () => {
    const cacheStore = new Map();
    const inFlightStore = new Map();
    let currentTime = 1_000_000;
    let quoteCalls = 0;

    const provider = createMockProvider({
      async quote(symbol) {
        quoteCalls += 1;
        await new Promise((r) => setTimeout(r, 15));
        return { symbol, regularMarketPrice: 150, currency: "USD" };
      },
    });

    const opts = {
      provider,
      cacheStore,
      inFlightStore,
      cacheTTL: 5000,
      maxCacheEntries: 2,
      now: () => currentTime,
    };

    // Concurrent deduplication (22)
    const [a, b] = await Promise.all([
      getFinancialData("NVDA", opts),
      getFinancialData("NVDA", opts),
    ]);
    assert.equal(quoteCalls, 1);
    assert.equal(a.data.market.price, 150);
    assert.equal(b.data.market.price, 150);

    // Cache hit + immutability (19)
    a.data.market.price = 999999;
    const c = await getFinancialData("NVDA", opts);
    assert.equal(quoteCalls, 1);
    assert.equal(c.data.market.price, 150);

    // Force refresh (23)
    await getFinancialData("NVDA", { ...opts, forceRefresh: true });
    assert.equal(quoteCalls, 2);

    // Cache expiration (20)
    currentTime += 6000;
    await getFinancialData("NVDA", opts);
    assert.equal(quoteCalls, 3);

    // Cache capacity eviction (21)
    await getFinancialData("AAPL", opts);
    await getFinancialData("MSFT", opts);
    assert.equal(cacheStore.size, 2);
    assert.equal(cacheStore.has("NVDA"), false);

    // Failed requests are not cached (24)
    const failProvider = createMockProvider({
      async quote() {
        throw new Error("Down");
      },
      async quoteSummary() {
        throw new Error("Down");
      },
    });
    const failed = await getFinancialData("FAIL", {
      provider: failProvider,
      cacheStore,
      inFlightStore,
      now: () => currentTime,
    });
    assert.equal(failed.status, "UNAVAILABLE");
    assert.equal(cacheStore.has("FAIL"), false);
  });
});
