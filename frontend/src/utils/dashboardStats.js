export function extractReportScore(item) {
  const candidates = [
    item?.businessScorecard?.score,
    item?.finalReport?.businessScorecard?.score,
    item?.score,
  ];
  for (const val of candidates) {
    if (
      typeof val === "number" &&
      Number.isFinite(val) &&
      val >= 0 &&
      val <= 100
    ) {
      return val;
    }
  }
  return null;
}

export function computeDashboardStats(reports = [], total = null) {
  const list = Array.isArray(reports) ? reports.filter(Boolean) : [];
  const totalResearch =
    Number.isSafeInteger(total) && total >= 0 ? total : list.length;

  let completedReports = 0;
  const companies = new Set();
  const scores = [];

  for (const item of list) {
    if (item.executionStatus === "FINISHED") {
      completedReports += 1;
    }
    const name =
      typeof item.company === "string" ? item.company.trim().toLowerCase() : "";
    if (name && name !== "unknown company") {
      companies.add(name);
    }
    const score = extractReportScore(item);
    if (score !== null) {
      scores.push(score);
    }
  }

  const averageScore =
    scores.length > 0
      ? Math.round(scores.reduce((sum, s) => sum + s, 0) / scores.length)
      : null;

  return {
    totalResearch,
    completedReports,
    companiesAnalyzed: companies.size,
    averageScore,
  };
}
