import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  LIVE_STAGES,
  deriveLiveStages,
} from "../src/utils/liveStageMapper.js";
import {
  createInitialProgress,
  researchProgressReducer,
} from "../src/utils/researchProgressReducer.js";
import { evaluatePassword } from "../src/utils/passwordValidation.js";

const frontendRoot = path.resolve(import.meta.dirname, "..");

function readSrc(rel) {
  return fs.readFileSync(path.join(frontendRoot, rel), "utf8");
}

test("Step 21.6: DashboardPage has 4 company shortcuts, synchronous in-flight guard, and fromSearch navigation", () => {
  const src = readSrc("src/pages/DashboardPage.jsx");
  for (const company of ["Infosys", "TCS", "Microsoft", "NVIDIA"]) {
    assert.ok(src.includes(company), `Expected shortcut ${company}`);
  }
  assert.match(src, /Explore Companies/);
  assert.match(src, /Explore a sample research report/);
  assert.match(src, /submittingRef\.current/);
  assert.match(src, /state:\s*\{\s*fromSearch:\s*true,\s*company:\s*cleanCompany\s*\}/);
  assert.match(src, /check Research History/i);
  assert.equal(src.includes("officialDomain"), false);
});

test("Full-width dashboard redesign: removes sidebar from all authenticated pages and uses TopNavbar, ResearchHero, CompanySearchBar, AgentArchitecture, Footer", () => {
  for (const page of [
    "src/pages/DashboardPage.jsx",
    "src/pages/ResearchHistoryPage.jsx",
    "src/pages/ResearchStatusPage.jsx",
  ]) {
    const pageSrc = readSrc(page);
    assert.equal(pageSrc.includes("WorkspaceSidebar"), false, `${page} must not render WorkspaceSidebar`);
  }

  const navbarSrc = readSrc("src/components/TopNavbar.jsx");
  assert.match(navbarSrc, /INTELLIGENCE PLATFORM/);
  assert.match(navbarSrc, /Research/);
  assert.match(navbarSrc, /History/);
  assert.match(navbarSrc, /Sample Report/);

  const heroSrc = readSrc("src/components/dashboard/ResearchHero.jsx");
  assert.match(heroSrc, /AI RESEARCH INTELLIGENCE/);
  assert.match(heroSrc, /Beyond the Numbers\./);
  assert.match(heroSrc, /Closer to the Truth\./);

  const searchSrc = readSrc("src/components/dashboard/CompanySearchBar.jsx");
  assert.match(searchSrc, /Enter any company name\.\.\./);
  assert.match(searchSrc, /Analyze Company/);

  const archSrc = readSrc("src/components/dashboard/AgentArchitecture.jsx");
  assert.match(archSrc, /POWERED BY FOUR SPECIALIZED AI AGENTS/);
  assert.match(archSrc, /Investment Research Committee/);
  assert.match(archSrc, /lucide-react/);

  const footerSrc = readSrc("src/components/Footer.jsx");
  assert.match(footerSrc, /© 2026 The Decision Desk/);
  assert.match(footerSrc, /Educational research only\./);

  const dropdownSrc = readSrc("src/components/UserProfileDropdown.jsx");
  assert.match(dropdownSrc, /Escape/);
  assert.match(dropdownSrc, /Sign Out/);

  const loadingHeroSrc = readSrc("src/components/research/ResearchLoadingHero.jsx");
  assert.match(loadingHeroSrc, /AI RESEARCH IN PROGRESS/);
  assert.match(loadingHeroSrc, /Our AI research committee is working on your report\./);
  assert.match(loadingHeroSrc, /Evidence-driven research\. Thoughtful analysis\./);
  assert.match(loadingHeroSrc, /Sparkles/);
  assert.match(loadingHeroSrc, /clearInterval/);
  assert.match(loadingHeroSrc, /5000/);

  const statusPageSrc = readSrc("src/pages/ResearchStatusPage.jsx");
  assert.match(statusPageSrc, /ResearchLoadingHero/);

  assert.equal(evaluatePassword("short").allValid, false);
  assert.equal(evaluatePassword("lowercase1!").allValid, false);
  assert.equal(evaluatePassword("NoNumber!").allValid, false);
  assert.equal(evaluatePassword("NoSpecial1").allValid, false);
  assert.equal(evaluatePassword("StrongPass1!").allValid, true);

  const fieldSrc = readSrc("src/components/Field.jsx");
  assert.match(fieldSrc, /EyeOff/);
  assert.match(fieldSrc, /type="button"/);

  const validationSrc = readSrc("src/utils/passwordValidation.js");
  assert.match(validationSrc, /Minimum 8 characters/);
  const reqSrc = readSrc("src/components/PasswordRequirements.jsx");
  assert.match(reqSrc, /✓ Passwords match/);
  assert.match(reqSrc, /Passwords do not match/);
});

test("Step 21.6: deriveLiveStages maps real SSE events to 6 user-facing stages and handles retry & polling fallback", () => {
  assert.deepEqual(
    LIVE_STAGES.map((s) => s.label),
    [
      "Company Discovery",
      "Intelligence Gathering",
      "Multi-Agent Analysis",
      "Evidence Verification",
      "Committee Evaluation",
      "Final Report Generation",
    ]
  );

  // Polling-only fallback (no SSE events yet, RUNNING in DB)
  let state = createInitialProgress();
  const pollingOnly = deriveLiveStages(state, { executionStatus: "RUNNING" });
  assert.equal(pollingOnly.activeIndex, 0);
  assert.equal(pollingOnly.stages[0].status, "active");
  assert.equal(pollingOnly.stages[0].description, "Research is in progress.");
  assert.equal(pollingOnly.stages[1].status, "upcoming");

  // Company resolved -> Intelligence Gathering
  state = researchProgressReducer(state, {
    id: 1,
    type: "COMPANY_RESOLVED",
    data: { officialDomain: "example.com" },
  });
  const gathering = deriveLiveStages(state, { executionStatus: "RUNNING" });
  assert.equal(gathering.activeIndex, 1);
  assert.equal(gathering.stages[0].status, "completed");
  assert.equal(gathering.stages[1].status, "active");

  // Document ready -> Multi-Agent Analysis
  state = researchProgressReducer(state, {
    id: 2,
    type: "DOCUMENT_READY",
    data: { sample: true },
  });
  const analyzing = deriveLiveStages(state, { executionStatus: "RUNNING" });
  assert.equal(analyzing.activeIndex, 2);
  assert.equal(analyzing.stages[1].status, "completed");
  assert.equal(analyzing.stages[2].status, "active");

  // Evidence Verification + retry plain-language status
  state = researchProgressReducer(state, {
    id: 3,
    type: "RETRY_STARTED",
    data: { agent: "financial", attempt: 2 },
  });
  const retrying = deriveLiveStages(state, { executionStatus: "RUNNING" });
  assert.equal(retrying.activeIndex, 3);
  assert.equal(retrying.stages[2].status, "completed");
  assert.equal(retrying.stages[3].status, "active");
  assert.equal(retrying.stages[3].description, "Checking additional evidence.");

  // Committee Evaluation
  state = researchProgressReducer(state, {
    id: 4,
    type: "COMMITTEE_STARTED",
    data: {},
  });
  const committee = deriveLiveStages(state, { executionStatus: "RUNNING" });
  assert.equal(committee.activeIndex, 4);
  assert.equal(committee.stages[3].status, "completed");
  assert.equal(committee.stages[4].status, "active");

  // Final Report Generation
  state = researchProgressReducer(state, {
    id: 5,
    type: "REPORT_SAVING",
    data: {},
  });
  const saving = deriveLiveStages(state, { executionStatus: "RUNNING" });
  assert.equal(saving.activeIndex, 5);
  assert.equal(saving.stages[4].status, "completed");
  assert.equal(saving.stages[5].status, "active");

  // Terminal FINISHED marks all 6 stages completed
  const finished = deriveLiveStages(state, { executionStatus: "FINISHED" });
  assert.equal(finished.stages.every((s) => s.status === "completed"), true);
});

test("Step 21.6: LiveResearchProgress omits raw activity feed, agent names, timestamps, and timers", () => {
  const src = readSrc("src/components/LiveResearchProgress.jsx");
  assert.equal(src.includes("activity-timeline"), false);
  assert.equal(src.includes("Financial Agent"), false);
  assert.equal(src.includes("Attempt"), false);
  assert.equal(src.includes("formatTime"), false);
  assert.match(src, /deriveLiveStages/);
  assert.match(src, /stages complete/);
  assert.match(src, /Completed/);
  assert.match(src, /Processing…/);
  assert.match(src, /Pending/);
  assert.match(src, /SegmentedSpinner/);
});

test("Step 21.6: ResearchStatusPage auto-scrolls once only when navigated fromSearch and preserves scroll otherwise", () => {
  const src = readSrc("src/pages/ResearchStatusPage.jsx");
  assert.match(src, /hasAutoScrolledRef/);
  assert.match(src, /location\.state\?\.fromSearch === true/);
  assert.match(src, /prefers-reduced-motion: reduce/);
  assert.match(src, /Back to Search/);
});

test("Section details reflect real stream events and survive another agent's analysis update", () => {
  const state = [
    { type: "COMPANY_RESOLVED", data: { officialDomain: "example.com" } },
    { type: "DOCUMENT_READY", data: { sample: true } },
    { type: "AGENT_COMPLETED", data: { agent: "financial", attempt: 1 } },
    { type: "VERIFICATION_PASSED", data: { agent: "financial", attempt: 1 } },
    { type: "AGENT_STARTED", data: { agent: "risk", attempt: 1 } },
  ].reduce(researchProgressReducer, createInitialProgress());

  const { activeIndex, stages } = deriveLiveStages(state);
  assert.equal(activeIndex, 3);
  assert.deepEqual(stages[0].details, ["Official website: example.com"]);
  assert.deepEqual(stages[1].details, ["Annual report sample loaded"]);
  assert.deepEqual(stages[2].details, ["Analysis received for 1 of 4 research areas"]);
  assert.deepEqual(stages[3].details, ["1 of 4 research areas verified"]);

  const committee = deriveLiveStages(
    researchProgressReducer(state, { type: "COMMITTEE_SKIPPED" })
  );
  assert.equal(committee.activeIndex, 4);
  assert.match(committee.stages[4].details[0], /limited report/);
});

test("Verification remains the current milestone after an analysis event for that agent", () => {
  const state = [
    { type: "VERIFICATION_STARTED", data: { agent: "news", attempt: 1 } },
    { type: "AGENT_COMPLETED", data: { agent: "news", attempt: 1 } },
  ].reduce(researchProgressReducer, createInitialProgress());

  assert.equal(deriveLiveStages(state).activeIndex, 3);
});

test("V2 UI: FinancialSnapshot handles missing metrics as N/A and AgentVerification labels PARTIALLY USABLE", () => {
  const snapshotSrc = readSrc("src/components/research/FinancialSnapshot.jsx");
  assert.match(snapshotSrc, /return "N\/A"/);
  assert.equal(snapshotSrc.includes("|| 0"), false);

  const verificationSrc = readSrc("src/components/research/AgentVerification.jsx");
  assert.match(verificationSrc, /PARTIALLY USABLE/);
  assert.match(verificationSrc, /VERIFIED/);
  assert.match(verificationSrc, /REJECTED/);

  const headerSrc = readSrc("src/components/research/ReportHeader.jsx");
  assert.match(headerSrc, /Business Assessment/);
  assert.match(headerSrc, /Valuation Assessment/);
  assert.match(headerSrc, /BusinessScoreHero/);
  assert.match(headerSrc, /business outlook/);
  assert.match(headerSrc, /Business research/);
  assert.match(headerSrc, /Investment verdict withheld/);
  assert.match(headerSrc, /Insufficient data for an investment verdict/);
  assert.match(headerSrc, /report-opening-scored/);

  const reportSrc = readSrc("src/components/research/ResearchReport.jsx");
  assert.match(reportSrc, /BusinessScoreBreakdown/);
  assert.match(reportSrc, /#score-breakdown/);

  const scorecardSrc = readSrc("src/components/research/BusinessScorecard.jsx");
  assert.match(scorecardSrc, /BusinessScoreHero/);
  assert.match(scorecardSrc, /BusinessScoreBreakdown/);
  assert.match(scorecardSrc, /Provisional/);
  assert.match(scorecardSrc, /Score unavailable/);
  assert.match(scorecardSrc, /Unavailable/);
  assert.match(scorecardSrc, /evidence coverage/);
  assert.match(scorecardSrc, /New Research/);
  assert.match(scorecardSrc, /CitationText/);

  const brandLogoSrc = readSrc("src/components/common/BrandLogo.jsx");
  assert.match(brandLogoSrc, /DDSealSvg/);
  assert.match(brandLogoSrc, /iconOnly/);
  assert.match(brandLogoSrc, /showTagline/);

  const topNavSrc = readSrc("src/components/TopNavbar.jsx");
  assert.match(topNavSrc, /DDSealSvg/);

  const stampSrc = readSrc("src/components/research/VerdictStamp.jsx");
  assert.match(stampSrc, /INVEST/);
  assert.match(stampSrc, /HOLD/);
  assert.match(stampSrc, /AVOID/);
  assert.match(stampSrc, /INSUFFICIENT DATA/);
  assert.match(stampSrc, /WITHHELD/);

  assert.match(headerSrc, /THE DECISION DESK/);
  assert.match(headerSrc, /report-watermark/);
  assert.match(headerSrc, /aria-hidden="true"/);
  assert.match(headerSrc, /VerdictStamp/);

  const logoSvg = readSrc("src/assets/decision-desk-logo.svg");
  assert.match(logoSvg, />DD<\/text>/);
  const faviconSvg = readSrc("public/favicon.svg");
  assert.match(faviconSvg, />DD<\/text>/);
});
