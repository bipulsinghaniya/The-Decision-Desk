import assert from "node:assert/strict";

import {
  verifyAgentResult,
  runRuleBasedChecks,
  buildEvidence,
} from "../services/verificationService.js";

const sourceUrl = "https://example.com/annual-report.pdf";

const financialResult = {
  agent: "financial",

  company: "Example Motors",

  status: "SUCCESS",

  analysis: {
    company: "Example Motors",

    revenueAnalysis: "Revenue increased by 10%.",

    profitabilityAnalysis: "Profit increased by 5%.",

    debtAnalysis: "Debt remained stable.",

    cashFlowAnalysis: "Cash flow was positive.",

    strengths: [],

    weaknesses: [],

    missingInformation: [],

    sources: [sourceUrl],

    summary: "Revenue and profit increased.",
  },

  evidence: {
    annualReport: [
      {
        title: "Example Annual Report",

        url: sourceUrl,

        pageNumber: 20,

        reportYear: 2026,

        content:
          "Revenue increased by 10%. " +
          "Profit increased by 5%. " +
          "Debt remained stable. " +
          "Cash flow was positive.",
      },
    ],

    web: [],
  },

  limitations: [],
};

function createAssessment() {
  const claims = [
    "Revenue increased by 10%.",
    "Profit increased by 5%.",
    "Debt remained stable.",
    "Cash flow was positive.",
  ];

  return {
    company: "Example Motors",

    agent: "financial",

    claims: claims.map((claim) => ({
      claim,

      status: "SUPPORTED",

      evidenceIds: ["RAG-1"],

      evidenceQuote: claim,

      reason: "Matches original evidence.",
    })),

    issues: [],

    feedback: "",

    summary: "All material claims are supported.",
  };
}

// TEST 1: Correct evidence

async function testCorrectEvidence() {
  const result = await verifyAgentResult(financialResult, {
    expectedCompany: "Example Motors",

    assessClaims: async () => createAssessment(),
  });

  assert.equal(result.verified, true);

  assert.equal(result.evidenceScore, 100);

  console.log("PASS: Correct evidence");
}

// TEST 2: Fabricated quotation (3/4 = 75% passes 60% threshold, excludes unsupported claim)

async function testFakeQuote() {
  const result = await verifyAgentResult(financialResult, {
    expectedCompany: "Example Motors",

    assessClaims: async () => {
      const response = createAssessment();

      response.claims[0].evidenceQuote = "Revenue increased by 99%.";

      return response;
    },
  });

  assert.equal(result.verified, true);

  assert.equal(result.evidenceScore, 75);

  assert.equal(result.claims[0].status, "UNSUPPORTED");

  assert.equal(result.usableClaimCount, 3);

  console.log("PASS: Fabricated quote detected and excluded");
}

// TEST 3: Invalid citation

async function testInvalidSource() {
  const input = structuredClone(financialResult);

  input.analysis.sources = ["https://fake-source.example/report"];

  const result = await verifyAgentResult(input, {
    expectedCompany: "Example Motors",

    assessClaims: async () => createAssessment(),
  });

  assert.equal(result.verified, false);

  assert.ok(result.issues.some((issue) => issue.category === "SOURCE"));

  console.log("PASS: Invalid source detected");
}

// TEST 4: Incorrect company

async function testWrongCompany() {
  const input = structuredClone(financialResult);

  input.analysis.company = "Another Company";

  const result = await verifyAgentResult(input, {
    expectedCompany: "Example Motors",

    assessClaims: async () => createAssessment(),
  });

  assert.equal(result.verified, false);

  console.log("PASS: Company mismatch detected");
}

// TEST 5: Incorrect news dates

function testNewsDates() {
  const newsResult = {
    agent: "news",

    company: "Example Motors",

    analysis: {
      company: "Example Motors",

      news: [
        {
          headline: "Old announcement",

          date: "2026-09-01",

          sentiment: "NEUTRAL",

          impact: "Business update",

          source: sourceUrl,
        },
      ],

      positiveDevelopments: [],

      negativeDevelopments: [],

      upcomingEvents: ["Investor meeting on 2026-04-23"],

      missingInformation: [],

      sources: [sourceUrl],

      summary: "Recent company developments.",
    },

    evidence: financialResult.evidence,
  };

  const issues = runRuleBasedChecks(
    newsResult,
    buildEvidence(newsResult),
    "Example Motors",
    "2026-12-06"
  );

  const dateIssues = issues.filter((issue) => issue.category === "DATE");

  assert.equal(dateIssues.length, 2);

  console.log("PASS: Incorrect news dates detected");
}

// TEST 6: Missing evidence

async function testMissingEvidence() {
  const input = structuredClone(financialResult);

  input.evidence = {
    annualReport: [],

    web: [],
  };

  const result = await verifyAgentResult(input, {
    expectedCompany: "Example Motors",

    assessClaims: async () => {
      throw new Error("LLM should not be called");
    },
  });

  assert.equal(result.verified, false);

  assert.equal(result.evidenceScore, 0);

  console.log("PASS: Missing evidence detected");
}

// TEST 7: Fabricated evidence ID (2/4 = 50% fails 60% threshold)

async function testInvalidEvidenceId() {
  const result = await verifyAgentResult(financialResult, {
    expectedCompany: "Example Motors",

    assessClaims: async () => {
      const response = createAssessment();

      response.claims[0].evidenceIds = ["RAG-999"];
      response.claims[1].evidenceIds = ["RAG-999"];

      return response;
    },
  });

  assert.equal(result.verified, false);

  assert.equal(result.evidenceScore, 50);

  assert.equal(result.usableClaimCount, 2);

  console.log("PASS: Invalid evidence ID detected");
}

// TEST 9: 60% threshold passes (3/5 supported claims) and ID formatting tolerance

async function testSixtyPercentThresholdAndIdFormatting() {
  const result = await verifyAgentResult(financialResult, {
    expectedCompany: "Example Motors",
    assessClaims: async () => ({
      company: "Example Motors",
      agent: "financial",
      claims: [
        {
          claim: "Revenue increased by 10%.",
          status: "SUPPORTED",
          evidenceIds: ["[rag-1]"],
          evidenceQuote: "Revenue increased by 10%.",
          reason: "Matches evidence.",
        },
        {
          claim: "Profit increased by 5%.",
          status: "SUPPORTED",
          evidenceIds: ["RAG-1"],
          evidenceQuote: "Profit increased by 5%.",
          reason: "Matches evidence.",
        },
        {
          claim: "Debt remained stable.",
          status: "SUPPORTED",
          evidenceIds: [" rag-1 "],
          evidenceQuote: "Debt remained stable.",
          reason: "Matches evidence.",
        },
        {
          claim: "Unsupported claim 1",
          status: "UNSUPPORTED",
          evidenceIds: [],
          evidenceQuote: "",
          reason: "Missing.",
        },
        {
          claim: "Unsupported claim 2",
          status: "UNSUPPORTED",
          evidenceIds: [],
          evidenceQuote: "",
          reason: "Missing.",
        },
      ],
      issues: [],
      feedback: "",
      summary: "3 of 5 supported.",
    }),
  });

  assert.equal(result.evidenceScore, 60);
  assert.equal(result.verified, true);
  assert.equal(result.usableClaimCount, 3);

  console.log("PASS: 60% threshold and evidence ID normalization");
}

// TEST 8: High-severity contradiction

async function testCriticalIssue() {
  const result = await verifyAgentResult(financialResult, {
    expectedCompany: "Example Motors",

    assessClaims: async () => {
      const response = createAssessment();

      response.issues.push({
        category: "CONTRADICTION",

        severity: "HIGH",

        description: "Material contradiction detected.",
      });

      return response;
    },
  });

  assert.equal(result.evidenceScore, 100);

  assert.equal(result.verified, false);

  console.log("PASS: High-severity issue blocks verification");
}

// Run all tests

async function runTests() {
  try {
    console.log("\nStarting Verification Tests...\n");

    await testCorrectEvidence();

    await testFakeQuote();

    await testInvalidSource();

    await testWrongCompany();

    testNewsDates();

    await testMissingEvidence();

    await testInvalidEvidenceId();

    await testCriticalIssue();

    await testSixtyPercentThresholdAndIdFormatting();

    console.log("\nAll 9 Verification Tests Passed!");
  } catch (error) {
    console.error("Verification test failed:", error.message);

    console.error(error.stack);

    process.exitCode = 1;
  }
}

runTests();
