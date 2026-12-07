import { describe, it, after } from "node:test";
import assert from "node:assert/strict";
import {
  initializeVectorStore,
  getVectorStore,
  getManifestStore,
  createDocumentId,
  getManifestRecordId,
  isReportIndexed,
  closeVectorStore,
} from "../rag/vectorStore.js";

describe("Pinecone VectorStore (no MongoDB dependency)", () => {
  after(async () => {
    await closeVectorStore();
  });

  it("connects to Pinecone and validates index dimensions (1024) and cosine metric", async () => {
    const info = await initializeVectorStore();
    assert.equal(info.name, process.env.PINECONE_INDEX_NAME || "bipul");
    assert.equal(info.dimension, Number(process.env.RAG_EMBEDDING_DIMENSIONS || 1024));
    assert.equal(info.metric, "cosine");

    const chunkStore = getVectorStore();
    const manifestStore = getManifestStore();
    assert.ok(chunkStore, "Chunk namespace handle should exist");
    assert.ok(manifestStore, "Manifest namespace handle should exist");
  });

  it("generates deterministic document IDs and distinct sample vs full IDs", () => {
    const doc = {
      company: "Infosys",
      source: "https://www.infosys.com/investors/reports-filings/annual-report/2025/annual-report-2025.pdf",
      reportYear: 2025,
    };

    const id1 = createDocumentId(doc);
    const id2 = createDocumentId({ ...doc, company: "  infosys  " });

    assert.equal(id1, id2);
    assert.equal(id1.length, 64);

    const sampleId = `${id1}-sample-20`;
    assert.notEqual(sampleId, id1);
    assert.equal(getManifestRecordId(sampleId), `manifest:${sampleId}`);
  });

  it("returns false for an unindexed documentId via Pinecone manifest namespace", async () => {
    const missingId = "nonexistent-report-id-check-only";
    const indexed = await isReportIndexed(missingId);
    assert.equal(indexed, false);
  });
});
