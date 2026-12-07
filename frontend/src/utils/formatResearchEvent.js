export function formatResearchEvent(event) {
  const data = event?.data || {};
  const agent = data.agent
    ? data.agent.charAt(0).toUpperCase() + data.agent.slice(1)
    : "";

  switch (event?.type) {
    case "RESEARCH_STARTED":
      return "Research started";
    case "DISCOVERING_COMPANY":
      return "Finding official company website...";
    case "COMPANY_RESOLVED":
      return data.officialDomain
        ? `Official company website identified: ${data.officialDomain}`
        : "Official company website identified.";
    case "STOCK_DISCOVERY_STARTED":
      return "Looking up exchange stock symbol";
    case "STOCK_DISCOVERY_COMPLETED":
      return data.symbol
        ? `Stock symbol resolved: ${data.symbol}`
        : "Stock symbol resolved";
    case "STOCK_DISCOVERY_FAILED":
      return "Stock symbol unavailable; continuing with document and web research";
    case "FINANCIAL_DATA_FETCHING":
      return "Fetching structured financial data";
    case "FINANCIAL_DATA_READY":
      return data.symbol
        ? `Structured financial snapshot ready (${data.symbol})`
        : "Structured financial snapshot ready";
    case "FINANCIAL_DATA_UNAVAILABLE":
      return "Structured financial data unavailable";
    case "DOCUMENT_PREPARING":
      return "Preparing annual report evidence";
    case "DOCUMENT_READY":
      return data.sample
        ? "Document preparation completed (20-chunk sample)"
        : "Document preparation completed";
    case "DOCUMENT_FAILED":
      return "Annual report evidence unavailable";
    case "AGENT_STARTED":
      return `${agent} Agent started`;
    case "AGENT_COMPLETED":
      return `${agent} Agent generated analysis`;
    case "AGENT_FAILED":
      return `${agent} Agent execution failed`;
    case "VERIFICATION_STARTED":
      return `Verifying ${agent} Agent evidence`;
    case "VERIFICATION_PASSED":
      return `${agent} Agent passed verification (${data.evidenceScore}%)`;
    case "VERIFICATION_FAILED":
      return typeof data.evidenceScore === "number"
        ? `${agent} Agent did not pass verification (${data.evidenceScore}%)`
        : `${agent} Agent verification failed`;
    case "RETRY_STARTED":
      return `Retrying ${agent} Agent — attempt ${data.attempt}/2`;
    case "COMMITTEE_STARTED":
      return "Investment Committee started";
    case "COMMITTEE_COMPLETED":
      return "Investment Committee completed";
    case "COMMITTEE_SKIPPED":
      return "Committee generated a fallback report without Gemini";
    case "COMMITTEE_FAILED":
      return "Committee generation failed";
    case "REPORT_SAVING":
      return "Saving final research report";
    case "RESEARCH_COMPLETED":
      return "Research execution completed";
    case "RESEARCH_FAILED":
      return "Research execution failed";
    default:
      return null;
  }
}
