import "../config/env.js";
import { TavilySearch } from "@langchain/tavily";

const DEFAULT_CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 100;
const MAX_RETRIES = 2;
const BASE_BACKOFF_MS = 500;

const queryCache = new Map();

function normalizeQuery(query) {
  return String(query || "").replace(/\s+/g, " ").trim();
}

function getCachedResults(cacheKey) {
  const entry = queryCache.get(cacheKey);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    queryCache.delete(cacheKey);
    return null;
  }
  return entry.results;
}

function setCachedResults(cacheKey, results) {
  if (queryCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = queryCache.keys().next().value;
    if (oldestKey) queryCache.delete(oldestKey);
  }
  queryCache.set(cacheKey, {
    results,
    expiresAt: Date.now() + DEFAULT_CACHE_TTL_MS,
  });
}

export function clearSearchCache() {
  queryCache.clear();
}

function classifyTavilyError(error, responsePayload = null) {
  const status =
    error?.status ||
    error?.response?.status ||
    responsePayload?.status ||
    null;
  const detailMessage =
    responsePayload?.detail?.error ||
    responsePayload?.error ||
    responsePayload?.message ||
    error?.message ||
    "Tavily search failed";
  const msg = String(detailMessage).split(/\r?\n/)[0];

  if (status === 401 || status === 403 || /invalid api key|unauthorized/i.test(msg)) {
    const err = new Error(`Tavily authentication error: ${msg}`);
    err.code = "TAVILY_AUTH_ERROR";
    err.status = status || 401;
    err.retryable = false;
    return err;
  }

  if (
    status === 432 ||
    status === 402 ||
    /usage limit|quota|exceeds your plan|credit/i.test(msg)
  ) {
    const err = new Error(`Tavily quota exceeded: ${msg}`);
    err.code = "TAVILY_QUOTA_EXCEEDED";
    err.status = status || 432;
    err.retryable = false;
    return err;
  }

  if (status === 429 || /rate limit|too many requests/i.test(msg)) {
    const err = new Error(`Tavily rate limit exceeded: ${msg}`);
    err.code = "TAVILY_RATE_LIMIT";
    err.status = 429;
    err.retryable = true;
    return err;
  }

  if (error?.name === "AbortError" || error?.name === "TimeoutError" || /timeout/i.test(msg)) {
    const err = new Error(`Tavily request timed out: ${msg}`);
    err.code = "TAVILY_TIMEOUT";
    err.retryable = true;
    return err;
  }

  const isTransientStatus = typeof status === "number" && status >= 500;
  const isNetworkCode = ["ECONNRESET", "ETIMEDOUT", "ENOTFOUND", "EAI_AGAIN"].includes(
    error?.cause?.code || error?.code
  );
  const err = new Error(msg);
  err.code = isTransientStatus
    ? "TAVILY_SERVER_ERROR"
    : isNetworkCode
      ? "TAVILY_NETWORK_ERROR"
      : "TAVILY_ERROR";
  err.status = status;
  err.retryable = isTransientStatus || isNetworkCode;
  return err;
}

export async function searchTavily(query, options = {}) {
  if (!process.env.TAVILY_API_KEY) {
    const err = new Error("TAVILY_API_KEY is missing");
    err.code = "TAVILY_CONFIG_ERROR";
    err.retryable = false;
    throw err;
  }

  const cleanQuery = normalizeQuery(query);
  if (!cleanQuery) {
    return [];
  }

  const {
    maxResults = 5,
    searchDepth = "basic",
    useCache = true,
    invokeSearchFn = null,
  } = options;

  const cacheKey = `${searchDepth}:${maxResults}:${cleanQuery.toLowerCase()}`;
  if (useCache && !invokeSearchFn) {
    const cached = getCachedResults(cacheKey);
    if (cached) {
      console.log(`[Tavily] Cache hit (${cached.length} results): ${cleanQuery}`);
      return cached;
    }
  }

  const executeSearch =
    invokeSearchFn ||
    (async () => {
      const searchTool = new TavilySearch({
        maxResults,
        searchDepth,
        includeAnswer: false,
        includeRawContent: false,
      });
      return searchTool.invoke({ query: cleanQuery });
    });

  let lastError = null;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      if (attempt === 0) {
        console.log(`[Tavily] Searching (${searchDepth}): ${cleanQuery}`);
      } else {
        console.warn(`[Tavily] Retry ${attempt}/${MAX_RETRIES}: ${cleanQuery}`);
      }

      const response = await executeSearch();

      let data = response;
      if (typeof response === "string") {
        try {
          data = JSON.parse(response);
        } catch {
          throw classifyTavilyError(new Error("Invalid JSON response from Tavily"));
        }
      }

      if (!data || typeof data !== "object") {
        throw classifyTavilyError(new Error("Empty Tavily search response"));
      }

      if (data.detail?.error || data.error) {
        throw classifyTavilyError(null, data);
      }

      if (!Array.isArray(data.results)) {
        throw classifyTavilyError(new Error("Invalid Tavily search response"), data);
      }

      const results = data.results.map((item) => ({
        title: item.title,
        url: item.url,
        content: item.content,
        score: item.score,
      }));

      console.log(`[Tavily] Query returned ${results.length} results`);

      if (useCache && !invokeSearchFn) {
        setCachedResults(cacheKey, results);
      }

      return results;
    } catch (error) {
      const classified = error?.code?.startsWith("TAVILY_")
        ? error
        : classifyTavilyError(error);
      lastError = classified;

      if (!classified.retryable || attempt >= MAX_RETRIES) {
        console.error(
          `[Tavily] Failed (${classified.code}): ${classified.message}`
        );
        throw classified;
      }

      const delayMs = BASE_BACKOFF_MS * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  throw lastError;
}
