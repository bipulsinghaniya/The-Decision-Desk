export const DEFAULT_PAGE_SIZE = 10;

export function normalizeHistoryReport(item) {
  if (!item || typeof item !== "object") {
    return null;
  }

  const executionStatus =
    typeof item.executionStatus === "string" ? item.executionStatus : "UNKNOWN";
  const researchStatus =
    typeof item.researchStatus === "string" ? item.researchStatus : "UNKNOWN";
  const committeeStatus =
    typeof item.committeeStatus === "string" ? item.committeeStatus : "UNKNOWN";

  let verdict = "UNAVAILABLE";
  if (
    executionStatus === "FINISHED" &&
    typeof item.verdict === "string" &&
    item.verdict.trim()
  ) {
    verdict = item.verdict.trim();
  }

  return {
    id: item._id || item.id || null,
    company:
      typeof item.company === "string" && item.company.trim()
        ? item.company.trim()
        : "Unknown company",
    officialDomain:
      typeof item.officialDomain === "string" && item.officialDomain.trim()
        ? item.officialDomain.trim()
        : null,
    executionStatus,
    researchStatus,
    committeeStatus,
    verdict,
    durationMs: Number.isFinite(item.durationMs) ? item.durationMs : null,
    createdAt: item.createdAt || null,
    completedAt: item.completedAt || null,
  };
}

export function filterHistoryReports(
  reports = [],
  { search = "", executionStatus = "ALL", researchStatus = "ALL" } = {}
) {
  const query = String(search || "").trim().toLowerCase();

  return reports.filter((report) => {
    if (!report) return false;

    if (query && !report.company.toLowerCase().includes(query)) {
      return false;
    }

    if (
      executionStatus !== "ALL" &&
      report.executionStatus !== executionStatus
    ) {
      return false;
    }

    if (researchStatus !== "ALL" && report.researchStatus !== researchStatus) {
      return false;
    }

    return true;
  });
}

export function computeHistoryStats(reports = [], total = 0) {
  let finishedOnPage = 0;
  let runningOnPage = 0;
  let failedOnPage = 0;

  for (const report of reports) {
    if (!report) continue;
    if (report.executionStatus === "FINISHED") finishedOnPage += 1;
    else if (report.executionStatus === "RUNNING") runningOnPage += 1;
    else if (report.executionStatus === "FAILED") failedOnPage += 1;
  }

  return {
    total: Number.isSafeInteger(total) && total >= 0 ? total : 0,
    finishedOnPage,
    runningOnPage,
    failedOnPage,
  };
}

export function getNextPageAfterDelete(currentPage, remainingOnPage) {
  if (remainingOnPage <= 0 && currentPage > 1) {
    return currentPage - 1;
  }
  return currentPage;
}

export function getReportActionLabel(executionStatus) {
  switch (executionStatus) {
    case "RUNNING":
      return "Track Progress";
    case "FINISHED":
      return "View Report";
    case "FAILED":
      return "View Details";
    default:
      return "View Details";
  }
}
