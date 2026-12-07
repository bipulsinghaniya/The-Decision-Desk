import yahooFinance from "../config/financialConfig.js";
import { discoverStock } from "../services/stockDiscoveryService.js";
import {
  clearFinancialCacheForTests,
  getFinancialData,
} from "../services/financialDataService.js";

async function main() {
  clearFinancialCacheForTests();

  let quoteCalls = 0;
  let summaryCalls = 0;
  const origQuote = yahooFinance.quote.bind(yahooFinance);
  const origSummary = yahooFinance.quoteSummary.bind(yahooFinance);

  yahooFinance.quote = async (...args) => {
    quoteCalls += 1;
    return origQuote(...args);
  };
  yahooFinance.quoteSummary = async (...args) => {
    summaryCalls += 1;
    return origSummary(...args);
  };

  try {
    const discovery = await discoverStock("Infosys");
    console.log("Infosys discovery:", JSON.stringify(discovery, null, 2));

    const infosys = await getFinancialData("INFY.NS");
    console.log("Infosys financial data:", JSON.stringify(infosys, null, 2));

    const nvidia = await getFinancialData("NVDA");
    console.log("NVIDIA financial data:", JSON.stringify(nvidia, null, 2));

    const callsBeforeCache = quoteCalls + summaryCalls;
    const cached = await getFinancialData("NVDA");
    const callsAfterCache = quoteCalls + summaryCalls;

    console.log("Cache verification:", {
      cacheHitNoExtraProviderCalls: callsBeforeCache === callsAfterCache,
      fetchedAtMatches:
        Boolean(cached.data) &&
        cached.data.fetchedAt === nvidia.data?.fetchedAt,
      totalQuoteCalls: quoteCalls,
      totalSummaryCalls: summaryCalls,
    });

    if (infosys.status === "UNAVAILABLE" || nvidia.status === "UNAVAILABLE") {
      process.exitCode = 1;
    }
  } finally {
    yahooFinance.quote = origQuote;
    yahooFinance.quoteSummary = origSummary;
  }
}

main().catch((error) => {
  console.error("Financial API live test failed:", error?.name || "Error");
  process.exitCode = 1;
});
