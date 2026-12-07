import yahooFinance, { FINANCIAL_CONFIG } from "../config/financialConfig.js";

const ADR_INDICATORS = /\b(adr|ads|depositary)\b/i;

export function normalizeName(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(
      /\b(limited|ltd|inc|incorporated|corporation|corp|plc|company|co|llc|adr|ads|depositary)\b/g,
      ""
    )
    .replace(/\s+/g, " ")
    .trim();
}

function classifyListing(item) {
  const name = `${item.longname || ""} ${item.shortname || ""}`;
  if (ADR_INDICATORS.test(name)) {
    return "ADR";
  }
  return "EQUITY_LISTING";
}

function formatCandidate(item) {
  return {
    symbol: item.symbol,
    company: item.longname || item.shortname || item.symbol,
    exchange: item.exchange || null,
    exchangeName: item.exchDisp || item.exchange || null,
    currency: item.currency || null,
    listingType: classifyListing(item),
  };
}

function getInitials(normalized) {
  return normalized
    .split(" ")
    .filter(Boolean)
    .map((w) => w[0])
    .join("");
}

function isIndianExchange(item) {
  const exch = String(item.exchange || "").toUpperCase();
  const sym = String(item.symbol || "").toUpperCase();
  return exch === "NSI" || exch === "NSE" || exch === "BSE" || sym.endsWith(".NS") || sym.endsWith(".BO");
}

function scoreEquityCandidate(item, normalizedQuery, queryTokens, officialDomain) {
  const longNorm = normalizeName(item.longname);
  const shortNorm = normalizeName(item.shortname);
  const symbolUpper = String(item.symbol || "").toUpperCase();
  const baseSymbol = symbolUpper.split(".")[0];
  const longInitials = getInitials(longNorm);

  let score = 0;

  if (longNorm === normalizedQuery || shortNorm === normalizedQuery) {
    score += 60;
  } else if (
    normalizedQuery.length >= 2 &&
    normalizedQuery.length <= 6 &&
    longInitials === normalizedQuery
  ) {
    score += 45;
  } else if (
    queryTokens.length > 0 &&
    (queryTokens.every((t) => longNorm.includes(t)) ||
      queryTokens.every((t) => shortNorm.includes(t)))
  ) {
    score += 35;
  } else if (
    queryTokens.some(
      (t) =>
        t.length >= 3 && (longNorm.includes(t) || shortNorm.includes(t))
    )
  ) {
    score += 15;
  }

  if (officialDomain) {
    const domainRoot = String(officialDomain)
      .toLowerCase()
      .replace(/^www\./, "")
      .split(".")[0];
    if (domainRoot && baseSymbol.toLowerCase() === domainRoot) {
      score += 15;
    }
  }

  if (classifyListing(item) === "ADR") {
    score -= 5;
  }

  return score;
}

export async function discoverStock(
  company,
  {
    provider = yahooFinance,
    officialDomain = null,
    preferredExchange = null,
    timeoutMs = FINANCIAL_CONFIG.requestTimeout,
  } = {}
) {
  const cleanCompany = String(company || "").trim();
  const normalizedQuery = normalizeName(cleanCompany);

  if (cleanCompany.length < 2 || cleanCompany.length > 120 || !normalizedQuery) {
    return {
      status: "NOT_FOUND",
      stock: null,
      candidates: [],
    };
  }

  let response;
  try {
    response = await Promise.race([
      provider.search(cleanCompany, {
        quotesCount: FINANCIAL_CONFIG.searchLimit,
        newsCount: 0,
      }),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("Stock discovery request timed out")), timeoutMs)
      ),
    ]);
  } catch (error) {
    console.error("[StockDiscovery] Provider search failed:", error?.name || "Error");
    return {
      status: "FAILED",
      stock: null,
      candidates: [],
      error: "Stock symbol lookup failed.",
    };
  }

  const rawQuotes = Array.isArray(response?.quotes) ? response.quotes : [];
  const equities = rawQuotes.filter(
    (q) =>
      q &&
      typeof q.symbol === "string" &&
      q.symbol.trim().length > 0 &&
      String(q.quoteType || "").toUpperCase() === "EQUITY"
  );

  if (equities.length === 0) {
    return {
      status: "NOT_FOUND",
      stock: null,
      candidates: [],
    };
  }

  const queryTokens = normalizedQuery.split(" ").filter((t) => t.length >= 2);
  const scored = equities
    .map((item) => ({
      item,
      candidate: formatCandidate(item),
      score: scoreEquityCandidate(item, normalizedQuery, queryTokens, officialDomain),
    }))
    .filter((entry) => entry.score >= 25)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) {
    return {
      status: "NOT_FOUND",
      stock: null,
      candidates: equities.slice(0, 5).map(formatCandidate),
    };
  }

  if (preferredExchange) {
    const pref = preferredExchange.toUpperCase();
    const matched = scored.find(
      (entry) =>
        String(entry.candidate.exchange || "").toUpperCase() === pref ||
        String(entry.candidate.exchangeName || "").toUpperCase() === pref
    );
    if (matched) {
      return {
        status: "RESOLVED",
        stock: matched.candidate,
        candidates: scored.map((s) => s.candidate),
      };
    }
  }

  const top = scored[0];
  const competitors = scored.filter(
    (entry) =>
      entry.candidate.symbol !== top.candidate.symbol &&
      top.score - entry.score <= 8
  );

  if (competitors.length > 0) {
    const allGroup = [top, ...competitors];
    const issuerNames = new Set(
      allGroup.map((e) => normalizeName(e.item.longname || e.item.shortname))
    );

    // When company identity is verified (officialDomain known) and all competing listings
    // belong to the exact same issuer (issuerNames.size === 1), prefer the primary domestic listing:
    // Indian companies -> NSE (.NS) then BSE (.BO); US companies -> NASDAQ/NYSE primary listing.
    if (officialDomain && issuerNames.size === 1) {
      const hasIndianListing = allGroup.some((e) => isIndianExchange(e.item));
      if (hasIndianListing) {
        const nse = allGroup.find(
          (e) =>
            String(e.item.exchange || "").toUpperCase() === "NSI" ||
            String(e.item.symbol || "").toUpperCase().endsWith(".NS")
        );
        const bse = allGroup.find(
          (e) =>
            String(e.item.exchange || "").toUpperCase() === "BSE" ||
            String(e.item.symbol || "").toUpperCase().endsWith(".BO")
        );
        const preferredIndian = nse || bse;
        if (preferredIndian) {
          return {
            status: "RESOLVED",
            stock: preferredIndian.candidate,
            candidates: scored.map((s) => s.candidate),
          };
        }
      }

      const US_PRIMARY_EXCHANGES = new Set(["NMS", "NYQ", "NAS", "NGM", "ASE", "PCX"]);
      const primaryUS = allGroup.find(
        (e) =>
          US_PRIMARY_EXCHANGES.has(String(e.item.exchange || "").toUpperCase()) &&
          !String(e.item.symbol || "").includes(".") &&
          e.candidate.listingType !== "ADR"
      );
      if (primaryUS) {
        return {
          status: "RESOLVED",
          stock: primaryUS.candidate,
          candidates: scored.map((s) => s.candidate),
        };
      }
    }

    return {
      status: "AMBIGUOUS",
      stock: null,
      candidates: [top.candidate, ...competitors.map((c) => c.candidate)],
    };
  }

  return {
    status: "RESOLVED",
    stock: top.candidate,
    candidates: scored.map((s) => s.candidate),
  };
}
