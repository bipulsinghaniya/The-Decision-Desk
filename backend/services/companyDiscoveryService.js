import { searchTavily } from "../tools/searchTool.js";
import { isBlockedDomain } from "../utils/urlSecurity.js";

const THIRD_PARTY_CONTEXT_DOMAINS = new Set([
  "linkedin.com",
  "twitter.com",
  "x.com",
  "facebook.com",
  "instagram.com",
  "youtube.com",
  "tiktok.com",
  "wikipedia.org",
  "wikidata.org",
  "wikimedia.org",
  "bloomberg.com",
  "reuters.com",
  "cnbc.com",
  "forbes.com",
  "wsj.com",
  "ft.com",
  "yahoo.com",
  "finance.yahoo.com",
  "google.com",
  "bing.com",
  "sec.gov",
  "bseindia.com",
  "nseindia.com",
  "moneycontrol.com",
  "screener.in",
  "investing.com",
  "marketwatch.com",
  "seekingalpha.com",
  "fool.com",
  "morningstar.com",
  "pitchbook.com",
  "crunchbase.com",
  "glassdoor.com",
  "indeed.com",
  "ambitionbox.com",
  "zoominfo.com",
  "dnb.com",
  "statista.com",
  "reddit.com",
  "medium.com",
  "substack.com",
  "github.com",
  "wikipedia.com",
  "britannica.com",
  "investopedia.com",
  "stockanalysis.com",
  "companiesmarketcap.com",
  "macrotrends.net",
  "simplywall.st",
  "tipranks.com",
  "barrons.com",
  "businessinsider.com",
  "economictimes.indiatimes.com",
  "indiatimes.com",
  "livemint.com",
]);

const SECOND_LEVEL_SUFFIXES = new Set([
  "co.in",
  "co.uk",
  "co.jp",
  "com.au",
  "com.sg",
  "com.br",
  "co.kr",
  "org.uk",
  "net.in",
  "org.in",
]);

const CORPORATE_STOPWORDS = new Set([
  "inc",
  "incorporated",
  "corp",
  "corporation",
  "ltd",
  "limited",
  "llc",
  "plc",
  "co",
  "company",
  "group",
  "holdings",
  "holding",
  "technologies",
  "technology",
  "systems",
  "services",
  "solutions",
  "international",
  "global",
  "enterprises",
  "the",
  "and",
]);

function normalizeHostname(hostname) {
  return String(hostname || "")
    .trim()
    .toLowerCase()
    .replace(/\.+$/, "");
}

function getRegistrableDomain(hostname) {
  const clean = normalizeHostname(hostname);
  const parts = clean.split(".").filter(Boolean);
  if (parts.length <= 2) {
    return clean;
  }

  const lastTwo = parts.slice(-2).join(".");
  if (SECOND_LEVEL_SUFFIXES.has(lastTwo) && parts.length >= 3) {
    return parts.slice(-3).join(".");
  }

  return lastTwo;
}

export function isThirdPartyContextDomain(domain) {
  const clean = normalizeHostname(domain);
  if (!clean) return true;
  for (const thirdParty of THIRD_PARTY_CONTEXT_DOMAINS) {
    if (clean === thirdParty || clean.endsWith(`.${thirdParty}`)) {
      return true;
    }
  }
  return false;
}

function extractCompanyTokens(company) {
  const rawTokens = String(company || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  const coreTokens = rawTokens.filter((t) => !CORPORATE_STOPWORDS.has(t));
  return coreTokens.length > 0 ? coreTokens : rawTokens;
}

function scoreCandidate(candidate, company, tokens) {
  let score = 0;
  const domainLabel = candidate.domain.split(".")[0] || "";
  const titleLower = (candidate.titles.join(" ") || "").toLowerCase();
  const contentLower = (candidate.snippets.join(" ") || "").toLowerCase();
  const companyLower = company.toLowerCase();
  const compactCompany = tokens.join("");

  if (compactCompany && domainLabel === compactCompany) {
    score += 40;
  } else if (
    tokens.some(
      (token) =>
        token.length >= 3 &&
        (domainLabel === token || domainLabel.includes(token))
    )
  ) {
    score += 24;
  }

  if (titleLower.includes(companyLower)) {
    score += 18;
  } else if (
    tokens.length > 0 &&
    tokens.every((token) => titleLower.includes(token))
  ) {
    score += 12;
  }

  if (
    titleLower.includes("official") ||
    contentLower.includes("official website") ||
    contentLower.includes("corporate website")
  ) {
    score += 10;
  }

  if (
    titleLower.includes("investor relations") ||
    titleLower.includes("annual report") ||
    candidate.hosts.some((h) => /^(ir|investor|investors)\./.test(h))
  ) {
    score += 12;
  }

  if (candidate.queryMatches.size > 1) {
    score += 10;
  }

  score += Math.min(candidate.sources.length * 4, 12);

  return score;
}

export async function discoverCompany(
  company,
  { searchFn = searchTavily } = {}
) {
  const cleanCompany = String(company || "").trim();
  if (cleanCompany.length < 2 || cleanCompany.length > 120) {
    return {
      company: cleanCompany,
      officialDomain: null,
      status: "NOT_FOUND",
      sources: [],
    };
  }

  const queries = [
    `${cleanCompany} official corporate website`,
    `${cleanCompany} investor relations official annual report`,
  ];

  let allResults = [];
  try {
    const batches = await Promise.all(
      queries.map(async (query, queryIndex) => {
        const results = await searchFn(query, {
          maxResults: 8,
          searchDepth: "basic",
        });
        return (Array.isArray(results) ? results : []).map((r) => ({
          ...r,
          queryIndex,
        }));
      })
    );
    allResults = batches.flat();
  } catch (error) {
    const errCode = error?.code || error?.name || "Error";
    const errMsg = error?.message ? String(error.message).split(/\r?\n/)[0] : "Search failed";
    console.error("[CompanyDiscovery] Search failed:", errCode, errMsg);
    return {
      company: cleanCompany,
      officialDomain: null,
      status: "FAILED",
      sources: [],
      diagnosticReason: `${errCode}: ${errMsg}`,
    };
  }

  const candidates = new Map();
  const supplementarySources = [];

  for (const item of allResults) {
    if (!item || typeof item.url !== "string") continue;

    let parsed;
    try {
      parsed = new URL(item.url);
    } catch {
      continue;
    }

    if (parsed.protocol !== "https:") continue;

    const hostname = normalizeHostname(parsed.hostname);
    if (!hostname || isBlockedDomain(hostname)) {
      continue;
    }

    const domain = getRegistrableDomain(hostname);
    if (!domain || isBlockedDomain(domain)) {
      continue;
    }

    if (isThirdPartyContextDomain(hostname) || isThirdPartyContextDomain(domain)) {
      if (
        supplementarySources.length < 5 &&
        !supplementarySources.some((s) => s.url === parsed.href)
      ) {
        supplementarySources.push({
          title: String(item.title || domain).trim().slice(0, 200),
          url: parsed.href.slice(0, 500),
        });
      }
      continue;
    }

    if (!candidates.has(domain)) {
      candidates.set(domain, {
        domain,
        hosts: [],
        titles: [],
        snippets: [],
        queryMatches: new Set(),
        sources: [],
      });
    }

    const entry = candidates.get(domain);
    entry.hosts.push(hostname);
    if (typeof item.title === "string" && item.title.trim()) {
      entry.titles.push(item.title.trim());
    }
    if (typeof item.content === "string" && item.content.trim()) {
      entry.snippets.push(item.content.trim());
    }
    entry.queryMatches.add(item.queryIndex);
    if (
      entry.sources.length < 5 &&
      !entry.sources.some((s) => s.url === parsed.href)
    ) {
      entry.sources.push({
        title: String(item.title || domain).trim().slice(0, 200),
        url: parsed.href.slice(0, 500),
      });
    }
  }

  if (candidates.size === 0) {
    return {
      company: cleanCompany,
      officialDomain: null,
      status: "NOT_FOUND",
      sources: [],
    };
  }

  const tokens = extractCompanyTokens(cleanCompany);
  const scored = [...candidates.values()]
    .map((candidate) => ({
      ...candidate,
      score: scoreCandidate(candidate, cleanCompany, tokens),
    }))
    .sort((a, b) => b.score - a.score);

  const top = scored[0];
  const second = scored[1];

  if (top.score < 20) {
    return {
      company: cleanCompany,
      officialDomain: null,
      status: "NOT_FOUND",
      sources: [],
    };
  }

  if (
    second &&
    second.score >= 24 &&
    top.score - second.score <= 6
  ) {
    return {
      company: cleanCompany,
      officialDomain: null,
      status: "AMBIGUOUS",
      sources: [...top.sources.slice(0, 2), ...second.sources.slice(0, 2)],
    };
  }

  if (isBlockedDomain(top.domain)) {
    return {
      company: cleanCompany,
      officialDomain: null,
      status: "FAILED",
      sources: [],
    };
  }

  return {
    company: cleanCompany,
    officialDomain: top.domain,
    status: "RESOLVED",
    sources: top.sources,
    supplementarySources,
  };
}
