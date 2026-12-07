import yahooFinance, { FINANCIAL_CONFIG } from "../config/financialConfig.js";

const MAX_QUOTE_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_REASONABLE_PE = 500;
const MIN_PEER_OBSERVATIONS = 2;

function toIsoDate(value) {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    const ms = value > 1e12 ? value : value * 1000;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  if (typeof value === "string") {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  return null;
}

function computeMedian(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }
  return sorted[mid];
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

export async function fetchValuationBenchmark(
  snapshot,
  {
    provider = yahooFinance,
    timeoutMs = FINANCIAL_CONFIG.requestTimeout,
    nowMs = Date.now(),
  } = {}
) {
  const symbol = snapshot?.symbol ? String(snapshot.symbol).trim().toUpperCase() : null;
  if (!symbol) {
    return {
      benchmark: null,
      gapReason: "Resolved stock identity is unavailable for benchmark lookup.",
    };
  }

  if (isQuoteStale(snapshot.quote?.priceAsOf, nowMs)) {
    return {
      benchmark: null,
      gapReason: "Market quote data is stale or missing quote timestamp.",
    };
  }

  const targetPE = snapshot.valuation?.trailingPE;
  if (typeof targetPE !== "number" || !Number.isFinite(targetPE) || targetPE <= 0) {
    return {
      benchmark: null,
      gapReason: "Target company trailing P/E multiple is unavailable or non-positive.",
    };
  }

  if (typeof provider?.recommendationsBySymbol !== "function") {
    return {
      benchmark: null,
      gapReason: "Peer recommendation provider is unavailable.",
    };
  }

  try {
    const recResult = await withTimeout(
      provider.recommendationsBySymbol(symbol),
      timeoutMs,
      "Yahoo Finance peer recommendations"
    );

    const candidateSymbols = (recResult?.recommendedSymbols || [])
      .map((item) => String(item?.symbol || "").trim().toUpperCase())
      .filter((sym) => sym && sym !== symbol)
      .slice(0, 8);

    if (candidateSymbols.length === 0) {
      return {
        benchmark: null,
        gapReason: "No comparable peer tickers were returned by Yahoo Finance.",
      };
    }

    const quoteResults = await Promise.allSettled(
      candidateSymbols.map((peerSym) =>
        withTimeout(provider.quote(peerSym), timeoutMs, `Peer quote ${peerSym}`)
      )
    );

    const allObservations = [];
    for (let i = 0; i < candidateSymbols.length; i += 1) {
      const res = quoteResults[i];
      if (res.status !== "fulfilled" || !res.value || typeof res.value !== "object") {
        continue;
      }
      const q = res.value;
      const peerSym = String(q.symbol || candidateSymbols[i]).trim().toUpperCase();
      if (peerSym !== candidateSymbols[i]) continue;

      const pe = q.trailingPE;
      if (typeof pe !== "number" || !Number.isFinite(pe) || pe <= 0 || pe >= MAX_REASONABLE_PE) {
        continue;
      }

      const priceAsOf = toIsoDate(q.regularMarketTime);
      if (isQuoteStale(priceAsOf, nowMs)) {
        continue;
      }

      allObservations.push({
        symbol: peerSym,
        companyName: q.longName || q.shortName || peerSym,
        exchange: q.fullExchangeName || q.exchange || null,
        currency: q.currency || null,
        metric: "trailingPE",
        period: "TTM",
        trailingPE: pe,
        priceAsOf,
        sourceUrl: `https://finance.yahoo.com/quote/${encodeURIComponent(peerSym)}/`,
      });
    }

    const targetCurrency = snapshot.currency || null;
    const sameCurrencyObservations = targetCurrency
      ? allObservations.filter((obs) => obs.currency === targetCurrency)
      : [];
    const selectedObservations =
      sameCurrencyObservations.length >= MIN_PEER_OBSERVATIONS
        ? sameCurrencyObservations
        : allObservations;

    if (selectedObservations.length < MIN_PEER_OBSERVATIONS) {
      return {
        benchmark: null,
        gapReason:
          "Comparable peer quotes lacked sufficient valid positive trailing P/E multiples with fresh timestamps.",
      };
    }

    const medianTrailingPE = computeMedian(
      selectedObservations.map((obs) => obs.trailingPE)
    );

    return {
      benchmark: {
        trailingPE: medianTrailingPE,
        metric: "trailingPE",
        period: "TTM",
        asOfDate: new Date(nowMs).toISOString(),
        observations: selectedObservations,
        sources: selectedObservations.map((obs) => obs.sourceUrl),
        methodology: `Median trailing P/E (${medianTrailingPE.toFixed(2)}x) across ${selectedObservations.length} Yahoo Finance comparable peers (${selectedObservations.map((obs) => obs.symbol).join(", ")}).`,
      },
      gapReason: null,
    };
  } catch (err) {
    return {
      benchmark: null,
      gapReason: `Comparable peer benchmark lookup failed (${err?.code === "TIMEOUT" ? "timeout" : "provider unavailable"}).`,
    };
  }
}

export function compareValuationMultiple({
  companyMultiple,
  benchmarkMultiple,
}) {
  if (
    typeof companyMultiple !== "number" ||
    typeof benchmarkMultiple !== "number" ||
    !Number.isFinite(companyMultiple) ||
    !Number.isFinite(benchmarkMultiple) ||
    companyMultiple <= 0 ||
    benchmarkMultiple <= 0
  ) {
    return null;
  }

  return {
    companyMultiple,
    benchmarkMultiple,
    relativePremium: companyMultiple / benchmarkMultiple - 1,
  };
}

export function isQuoteStale(priceAsOf, nowMs = Date.now()) {
  if (!priceAsOf) return true;
  const parsed = Date.parse(priceAsOf);
  if (Number.isNaN(parsed)) return true;
  return nowMs - parsed > MAX_QUOTE_AGE_MS;
}

export function assessAvailableValuation(
  evidence,
  { benchmark = null, nowMs = Date.now(), benchmarkGapReason = null } = {}
) {
  const snapshot = evidence?.financialSnapshot || null;
  const limitations = [];
  const supportingClaimIds = (evidence?.claims || [])
    .filter((c) => c.agent === "financial")
    .map((c) => c.id);

  if (!snapshot?.symbol) {
    return {
      status: "UNAVAILABLE",
      summary:
        "Structured market quote and valuation multiples are unavailable.",
      methodology: "No structured valuation inputs available.",
      supportingClaimIds: [],
      limitations: [
        "Structured financial quote and valuation data is unavailable.",
      ],
    };
  }

  const trailingPE = snapshot.valuation?.trailingPE ?? null;
  const forwardPE = snapshot.valuation?.forwardPE ?? null;
  const priceToBook = snapshot.valuation?.priceToBook ?? null;
  const evToEbitda = snapshot.valuation?.enterpriseToEbitda ?? null;
  const priceAsOf = snapshot.quote?.priceAsOf ?? null;

  if (isQuoteStale(priceAsOf, nowMs)) {
    limitations.push("Market quote timestamp is missing or stale.");
  }

  if (trailingPE !== null && trailingPE <= 0) {
    limitations.push(
      "Trailing P/E is non-positive or unsuitable due to negative/zero earnings."
    );
  }

  const hasMultiples =
    trailingPE !== null ||
    forwardPE !== null ||
    priceToBook !== null ||
    evToEbitda !== null;

  if (!hasMultiples) {
    return {
      status: "UNAVAILABLE",
      summary: "Valuation multiples are unavailable for this company.",
      methodology: "Insufficient valuation multiples from provider.",
      supportingClaimIds,
      limitations: [
        ...limitations,
        "Valuation multiples unavailable.",
      ],
    };
  }

  // Do not classify valuation using arbitrary thresholds without a defensible peer/historical benchmark.
  const peerTrailingPE =
    typeof benchmark?.trailingPE === "number" &&
    Number.isFinite(benchmark.trailingPE) &&
    benchmark.trailingPE > 0
      ? benchmark.trailingPE
      : null;

  const comparison = compareValuationMultiple({
    companyMultiple: trailingPE,
    benchmarkMultiple: peerTrailingPE,
  });

  if (!comparison || isQuoteStale(priceAsOf, nowMs)) {
    limitations.push(
      benchmarkGapReason ||
        "No defensible peer or historical valuation benchmark is available."
    );

    return {
      status: "UNAVAILABLE",
      summary:
        "Company valuation multiples were retrieved from Yahoo Finance, but no defensible peer or historical benchmark is available to classify valuation.",
      methodology:
        "Provider multiples inspected; benchmark comparison unavailable.",
      supportingClaimIds,
      limitations,
    };
  }

  const premium = comparison.relativePremium;
  const revenueGrowth = snapshot.fundamentals?.revenueGrowth ?? null;
  const profitMargins = snapshot.fundamentals?.profitMargins ?? null;
  const freeCashflow = snapshot.fundamentals?.freeCashflow ?? null;

  let status = "FAIR";
  if (premium <= -0.15 && (profitMargins === null || profitMargins > 0)) {
    status = "ATTRACTIVE";
  } else if (
    premium >= 0.35 &&
    (revenueGrowth === null || revenueGrowth < 0.25)
  ) {
    status = "EXPENSIVE";
  }

  return {
    status,
    summary: `Trailing P/E (${trailingPE.toFixed(2)}) compared against benchmark (${peerTrailingPE.toFixed(2)}, relative premium ${(premium * 100).toFixed(1)}%), alongside growth (${revenueGrowth ?? "N/A"}), profitability (${profitMargins ?? "N/A"}), and free cash flow (${freeCashflow ?? "N/A"}).`,
    methodology:
      benchmark?.methodology ||
      "Relative trailing P/E comparison against supplied peer/historical benchmark with growth and profitability context.",
    supportingClaimIds,
    limitations,
    ...(benchmark?.observations?.length
      ? {
          benchmark: {
            trailingPE: peerTrailingPE,
            metric: benchmark.metric || "trailingPE",
            period: benchmark.period || "TTM",
            asOfDate: benchmark.asOfDate || null,
            peerCount: benchmark.observations.length,
            peers: benchmark.observations,
            sources: benchmark.sources || [],
          },
        }
      : {}),
  };
}
