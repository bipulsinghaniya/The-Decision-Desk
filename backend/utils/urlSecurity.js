import dns from "node:dns/promises";
import net from "node:net";

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata.google.internal",
  "169.254.169.254",
]);

function ipv4ToInt(ip) {
  return ip
    .split(".")
    .reduce((acc, octet) => ((acc << 8) + Number(octet)) >>> 0, 0);
}

function inIpv4Range(ip, cidrBase, prefixBits) {
  const mask = prefixBits === 0 ? 0 : (~0 << (32 - prefixBits)) >>> 0;
  return (ipv4ToInt(ip) & mask) === (ipv4ToInt(cidrBase) & mask);
}

export function isPrivateOrReservedIp(ip) {
  if (!ip || typeof ip !== "string") return true;

  const cleaned = ip.replace(/^\[|\]$/g, "").split("%")[0].toLowerCase();

  if (cleaned.startsWith("::ffff:")) {
    const mapped = cleaned.slice(7);
    if (net.isIPv4(mapped)) {
      return isPrivateOrReservedIp(mapped);
    }
  }

  if (net.isIPv4(cleaned)) {
    return (
      inIpv4Range(cleaned, "0.0.0.0", 8) ||
      inIpv4Range(cleaned, "10.0.0.0", 8) ||
      inIpv4Range(cleaned, "100.64.0.0", 10) ||
      inIpv4Range(cleaned, "127.0.0.0", 8) ||
      inIpv4Range(cleaned, "169.254.0.0", 16) ||
      inIpv4Range(cleaned, "172.16.0.0", 12) ||
      inIpv4Range(cleaned, "192.0.0.0", 24) ||
      inIpv4Range(cleaned, "192.168.0.0", 16) ||
      inIpv4Range(cleaned, "198.18.0.0", 15) ||
      inIpv4Range(cleaned, "224.0.0.0", 4) ||
      inIpv4Range(cleaned, "240.0.0.0", 4)
    );
  }

  if (net.isIPv6(cleaned)) {
    return (
      cleaned === "::" ||
      cleaned === "::1" ||
      cleaned.startsWith("fc") ||
      cleaned.startsWith("fd") ||
      cleaned.startsWith("fe8") ||
      cleaned.startsWith("fe9") ||
      cleaned.startsWith("fea") ||
      cleaned.startsWith("feb") ||
      cleaned.startsWith("ff")
    );
  }

  return true;
}

export function isBlockedDomain(domain) {
  const lower = String(domain || "").trim().toLowerCase();
  if (!lower) return true;
  if (BLOCKED_HOSTNAMES.has(lower)) return true;
  if (
    lower.endsWith(".local") ||
    lower.endsWith(".localhost") ||
    lower.endsWith(".internal") ||
    lower.endsWith(".arpa")
  ) {
    return true;
  }
  if (net.isIP(lower) !== 0) return true;
  return false;
}

export async function assertSafeRemoteUrl(rawUrl, officialDomain, lookupFn = dns.lookup) {
  const url = new URL(rawUrl);

  if (url.protocol !== "https:") {
    throw new Error("Untrusted PDF URL: HTTPS required");
  }

  const hostname = url.hostname.toLowerCase();
  const domain = String(officialDomain || "").trim().toLowerCase();

  if (!domain || isBlockedDomain(domain) || isBlockedDomain(hostname)) {
    throw new Error("Untrusted PDF URL: blocked domain");
  }

  const isOfficial = hostname === domain || hostname.endsWith(`.${domain}`);
  if (!isOfficial) {
    throw new Error("Untrusted PDF URL: domain mismatch");
  }

  const records = await lookupFn(hostname, { all: true });
  if (!Array.isArray(records) || records.length === 0) {
    throw new Error("Untrusted PDF URL: DNS resolution failed");
  }

  for (const entry of records) {
    if (isPrivateOrReservedIp(entry.address)) {
      throw new Error("Untrusted PDF URL: private or reserved IP blocked");
    }
  }

  return url;
}
