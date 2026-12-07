import { describe, it, after } from "node:test";
import assert from "node:assert/strict";
import {
  prepareCompanyDocuments,
  getResearchEvidence,
  generateRagAnswer,
} from "../rag/ragService.js";
import {
  initializeVectorStore,
  createDocumentId,
  getReportManifest,
  closeVectorStore,
  waitForCondition,
} from "../rag/vectorStore.js";

describe("Complete RAG Pipeline (Pinecone-only)", () => {
  after(async () => {
    await closeVectorStore();
  });

  it("indexes 20 sample chunks, retrieves cited evidence, generates answer, and reuses Pinecone manifest cache", async () => {
    const company = "Infosys";
    const officialDomain = "infosys.com";
    const question =
      "What does the annual report say about the financial performance and business strategy of Infosys?";

    // Verify Pinecone index & dimensions (1024, cosine)
    const info = await initializeVectorStore();
    assert.equal(info.dimension, 1024);
    assert.equal(info.metric, "cosine");

    // Step 1: Index 20 sample chunks only
    const report = await prepareCompanyDocuments(company, officialDomain, {
      maxChunks: 20,
    });

    assert.ok(report.documentId, "Expected documentId");
    assert.equal(report.sample, true);

    const fullId = createDocumentId({
      company,
      source: report.source,
      reportYear: report.reportYear,
    });
    assert.notEqual(
      report.documentId,
      fullId,
      "Sample documentId must differ from full report documentId"
    );

    // Verify manifest record exists in capitalgraph-v2-manifests
    const manifest = await getReportManifest(report.documentId);
    assert.ok(manifest, "Expected manifest record in capitalgraph-v2-manifests");
    assert.equal(manifest.status, "READY");
    assert.equal(Number(manifest.expectedChunkCount), 20);

    // Step 2: Retrieve evidence (with bounded retry for Pinecone query visibility)
    let evidence;
    await waitForCondition(
      async () => {
        evidence = await getResearchEvidence(question, report.documentId, {
          topK: 5,
        });
        return evidence.chunks.length > 0;
      },
      {
        maxAttempts: 10,
        delayMs: 2000,
        label: "Pinecone semantic search visibility",
      }
    );

    assert.ok(evidence.chunks.length > 0, "No evidence retrieved");
    for (const chunk of evidence.chunks) {
      assert.notEqual(chunk.metadata.type, "manifest");
      assert.equal(chunk.metadata.documentId, report.documentId);
      assert.ok(chunk.metadata.source, "Expected PDF source URL");
      assert.ok(chunk.metadata.pageNumber !== undefined, "Expected pageNumber");
      assert.ok(chunk.metadata.reportYear !== undefined, "Expected reportYear");
      assert.ok(chunk.pageContent, "Expected original chunk text");
    }

    // Step 3: Generate answer with citations
    const result = await generateRagAnswer(company, question, report.documentId);
    assert.ok(result.answer, "Expected generated answer");
    assert.ok(Array.isArray(result.sources) && result.sources.length > 0, "Expected sources");

    // Step 4: Check cache reuse via Pinecone manifest
    const cachedReport = await prepareCompanyDocuments(company, officialDomain, {
      maxChunks: 20,
    });
    assert.equal(cachedReport.cached, true);
    assert.equal(cachedReport.documentId, report.documentId);
  });
});
