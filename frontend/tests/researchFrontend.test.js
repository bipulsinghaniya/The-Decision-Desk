import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  RESEARCH_AGENTS,
  RESEARCH_METHODOLOGY,
} from "../src/config/researchAgents.js";

test("RESEARCH_AGENTS defines four static informational agent cards", () => {
  assert.equal(RESEARCH_AGENTS.length, 4);
  assert.deepEqual(
    RESEARCH_AGENTS.map((a) => a.id),
    ["financial", "market", "news", "risk"]
  );
  assert.equal(RESEARCH_METHODOLOGY.length, 4);
});

test("researchService uses /research paths without /api prefix duplication", () => {
  const serviceSource = fs.readFileSync(
    path.join(process.cwd(), "src", "services", "researchService.js"),
    "utf8"
  );
  assert.ok(serviceSource.includes('api.post("/research"'));
  assert.ok(serviceSource.includes("api.get("));
  assert.ok(!serviceSource.includes("/api/research"));
  assert.ok(!serviceSource.includes("officialDomain"));
  assert.ok(serviceSource.includes("company: cleanCompany"));
});

test("useResearch hook uses 3000ms fallback polling, 15000ms live safety polling, and AbortController cleanup", () => {
  const hookSource = fs.readFileSync(
    path.join(process.cwd(), "src", "hooks", "useResearch.js"),
    "utf8"
  );
  assert.ok(hookSource.includes("FALLBACK_POLL_INTERVAL = 3000"));
  assert.ok(hookSource.includes("LIVE_SAFETY_POLL_INTERVAL = 15000"));
  assert.ok(hookSource.includes("new AbortController()"));
  assert.ok(hookSource.includes("controller.abort()"));
  assert.ok(hookSource.includes('result?.executionStatus === "RUNNING"'));
});

test("DashboardPage and ResearchStatusPage handle required HTTP errors and do not use dangerouslySetInnerHTML", () => {
  const dashboardSource = fs.readFileSync(
    path.join(process.cwd(), "src", "pages", "DashboardPage.jsx"),
    "utf8"
  );
  const statusSource = fs.readFileSync(
    path.join(process.cwd(), "src", "pages", "ResearchStatusPage.jsx"),
    "utf8"
  );

  for (const code of ["409", "503", "400", "401"]) {
    assert.ok(
      dashboardSource.includes(code),
      `DashboardPage should handle HTTP ${code}`
    );
  }
  assert.ok(dashboardSource.includes("Unable to connect to the research server."));
  const researchCardSource = fs.readFileSync(
    path.join(process.cwd(), "src", "components", "dashboard", "CompanyResearchCard.jsx"),
    "utf8"
  );
  assert.ok(!dashboardSource.includes("officialDomain"));
  assert.ok(researchCardSource.includes("Official website and research sources are discovered automatically."));
  assert.ok(dashboardSource.includes("submittingRef.current || loading"));
  assert.ok(!dashboardSource.includes("dangerouslySetInnerHTML"));
  assert.ok(!statusSource.includes("dangerouslySetInnerHTML"));
  assert.ok(statusSource.includes("LiveResearchProgress"));
  assert.ok(statusSource.includes("<ResearchReport research={research} />"));
});

test("Built frontend bundle contains no backend secrets", () => {
  const distDir = path.join(process.cwd(), "dist", "assets");
  if (!fs.existsSync(distDir)) {
    return;
  }
  const files = fs.readdirSync(distDir).filter((f) => f.endsWith(".js"));
  assert.ok(files.length > 0, "Expected built JS bundle");

  const forbidden = [
    "PINECONE_API_KEY",
    "TAVILY_API_KEY",
    "BREVO_API_KEY",
    "JWT_SECRET",
    "MONGO_URI",
    "REDIS_PASS",
    "GOOGLE_API_KEY",
    "SMTP_PASS",
  ];

  for (const file of files) {
    const content = fs.readFileSync(path.join(distDir, file), "utf8");
    for (const key of forbidden) {
      assert.ok(!content.includes(key), `Found secret identifier ${key} in bundle`);
    }
  }
});
