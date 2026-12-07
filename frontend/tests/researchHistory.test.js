import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  DEFAULT_PAGE_SIZE,
  normalizeHistoryReport,
  filterHistoryReports,
  computeHistoryStats,
  getNextPageAfterDelete,
  getReportActionLabel,
} from "../src/utils/historyUtils.js";
import { getVerdictStyle } from "../src/utils/reportFormatters.js";

const frontendRoot = path.resolve(import.meta.dirname, "..");

function readSrc(rel) {
  return fs.readFileSync(path.join(frontendRoot, rel), "utf8");
}

test("1-3: researchService uses /research endpoints with page/limit params and reuses Axios client", () => {
  const serviceSrc = readSrc("src/services/researchService.js");
  assert.match(serviceSrc, /import api from "\.\.\/api\/client"/);
  assert.match(serviceSrc, /api\.get\("\/research"/);
  assert.match(serviceSrc, /params:\s*\{\s*page,\s*limit,?\s*\}/);
  assert.match(serviceSrc, /api\.delete\(/);
  assert.equal(serviceSrc.includes("/api/api/"), false);
  assert.equal(DEFAULT_PAGE_SIZE, 10);
});

test("4-5, 17-18: normalizeHistoryReport normalizes API fields, handles missing fields, and separates PARTIAL/FINISHED/INSUFFICIENT DATA", () => {
  const running = normalizeHistoryReport({
    _id: "r1",
    company: "NVIDIA",
    officialDomain: null,
    executionStatus: "RUNNING",
    researchStatus: "PENDING",
    committeeStatus: "PENDING",
    verdict: "INVEST",
    durationMs: null,
    createdAt: "2026-12-06T18:00:00.000Z",
  });
  assert.equal(running.id, "r1");
  assert.equal(running.officialDomain, null);
  assert.equal(running.verdict, "UNAVAILABLE");

  const partial = normalizeHistoryReport({
    _id: "r2",
    company: "Infosys",
    officialDomain: "infosys.com",
    executionStatus: "FINISHED",
    researchStatus: "PARTIAL",
    committeeStatus: "INSUFFICIENT_DATA",
    verdict: "INSUFFICIENT DATA",
    durationMs: 75598,
  });
  assert.equal(partial.executionStatus, "FINISHED");
  assert.equal(partial.researchStatus, "PARTIAL");
  assert.equal(partial.verdict, "INSUFFICIENT DATA");
  assert.equal(getVerdictStyle(partial.verdict), "warning");

  const minimal = normalizeHistoryReport({});
  assert.equal(minimal.company, "Unknown company");
  assert.equal(minimal.executionStatus, "UNKNOWN");
  assert.equal(minimal.durationMs, null);
});

test("6-8: action labels map RUNNING -> Track Progress, FINISHED -> View Report, FAILED -> View Details", () => {
  assert.equal(getReportActionLabel("RUNNING"), "Track Progress");
  assert.equal(getReportActionLabel("FINISHED"), "View Report");
  assert.equal(getReportActionLabel("FAILED"), "View Details");
});

test("9-13: RUNNING reports cannot be deleted, modal requires confirmation, duplicate deletes blocked, and empty page moves back", () => {
  const cardSrc = readSrc("src/components/history/ResearchHistoryCard.jsx");
  assert.match(cardSrc, /disabled=\{isRunning\}/);

  const modalSrc = readSrc("src/components/history/DeleteResearchModal.jsx");
  assert.match(modalSrc, /role="dialog"/);
  assert.match(modalSrc, /aria-modal="true"/);
  assert.match(modalSrc, /Delete Research Report\?/);
  assert.match(modalSrc, /Escape/);

  const pageSrc = readSrc("src/pages/ResearchHistoryPage.jsx");
  assert.match(pageSrc, /if \(!id \|\| deleting\) return;/);
  assert.match(pageSrc, /await deleteResearch\(id\)/);
  assert.match(pageSrc, /await refresh\(\)/);

  assert.equal(getNextPageAfterDelete(1, 0), 1);
  assert.equal(getNextPageAfterDelete(2, 0), 1);
  assert.equal(getNextPageAfterDelete(2, 3), 2);
});

test("14-16, 25: filtering, pagination boundaries, empty states, and non-fabricated statistics work properly", () => {
  const reports = [
    normalizeHistoryReport({
      _id: "1",
      company: "Infosys",
      executionStatus: "FINISHED",
      researchStatus: "PARTIAL",
    }),
    normalizeHistoryReport({
      _id: "2",
      company: "NVIDIA",
      executionStatus: "RUNNING",
      researchStatus: "PENDING",
    }),
    normalizeHistoryReport({
      _id: "3",
      company: "Apple",
      executionStatus: "FAILED",
      researchStatus: "FAILED",
    }),
  ];

  assert.equal(
    filterHistoryReports(reports, { search: "inf" }).length,
    1
  );
  assert.equal(
    filterHistoryReports(reports, { executionStatus: "RUNNING" }).length,
    1
  );
  assert.equal(
    filterHistoryReports(reports, { researchStatus: "PARTIAL" }).length,
    1
  );
  assert.equal(
    filterHistoryReports(reports, { search: "nonexistent" }).length,
    0
  );

  const stats = computeHistoryStats(reports, 24);
  assert.equal(stats.total, 24);
  assert.equal(stats.finishedOnPage, 1);
  assert.equal(stats.runningOnPage, 1);
  assert.equal(stats.failedOnPage, 1);

  const statsSrc = readSrc("src/components/history/HistoryStats.jsx");
  assert.match(statsSrc, /On this page/);

  const filtersSrc = readSrc("src/components/history/HistoryFilters.jsx");
  assert.match(filtersSrc, /Search and filters apply to the current page\./);

  const paginationSrc = readSrc("src/components/history/HistoryPagination.jsx");
  assert.match(paginationSrc, /disabled \|\| page <= 1/);
  assert.match(paginationSrc, /disabled \|\| page >= totalPages/);

  const emptySrc = readSrc("src/components/history/HistoryEmptyState.jsx");
  assert.match(emptySrc, /No research reports yet/);
  assert.match(emptySrc, /No matching reports found on this page\./);
});

test("19-24: hook cancels stale requests, stops auto-refresh when no RUNNING jobs, /history is protected, and company-only submit preserved", () => {
  const hookSrc = readSrc("src/hooks/useResearchHistory.js");
  assert.match(hookSrc, /new AbortController\(\)/);
  assert.match(hookSrc, /requestSeqRef/);
  assert.match(hookSrc, /if \(!hasRunning\)/);
  assert.match(hookSrc, /AUTO_REFRESH_INTERVAL = 10000/);

  const appSrc = readSrc("src/App.jsx");
  assert.match(appSrc, /path="\/history"/);
  assert.match(appSrc, /<ProtectedRoute>\s*<ResearchHistoryPage \/>\s*<\/ProtectedRoute>/);

  const sidebarSrc = readSrc("src/components/WorkspaceSidebar.jsx");
  assert.match(sidebarSrc, /to="\/history"/);
  assert.match(sidebarSrc, /Research History/);

  const dashboardSrc = readSrc("src/pages/DashboardPage.jsx");
  const recentSrc = readSrc("src/components/dashboard/RecentResearch.jsx");
  assert.match(recentSrc, /to="\/history"/);
  assert.equal(dashboardSrc.includes("officialDomain"), false);

  const pageSrc = readSrc("src/pages/ResearchHistoryPage.jsx");
  assert.match(pageSrc, /navigate\(`\/research\/\$\{researchId\}`\)/);
  assert.equal(pageSrc.includes("startResearch"), false);
});
