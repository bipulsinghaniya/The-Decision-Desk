import { Pinecone } from "@pinecone-database/pinecone";
import { createHash } from "node:crypto";
import dotenv from "dotenv";

dotenv.config();

const DEFAULT_INDEX_NAME = "bipul";
const DEFAULT_NAMESPACE = "capitalgraph-v2";
const DEFAULT_MANIFEST_NAMESPACE = "capitalgraph-v2-manifests";
const DEFAULT_EMBEDDING_MODEL = "gemini-embedding-2";
const DEFAULT_DIMENSIONS = 1024;
const DEFAULT_METRIC = "cosine";
const FETCH_BATCH_SIZE = 100;

let pinecone;
let indexInstance;
let chunkNamespace;
let manifestNamespace;

function getIndexName() {
  return process.env.PINECONE_INDEX_NAME || DEFAULT_INDEX_NAME;
}

function getChunkNamespaceName() {
  return process.env.PINECONE_NAMESPACE || DEFAULT_NAMESPACE;
}

function getManifestNamespaceName() {
  return process.env.PINECONE_MANIFEST_NAMESPACE || DEFAULT_MANIFEST_NAMESPACE;
}

function getExpectedDimensions() {
  return Number(process.env.RAG_EMBEDDING_DIMENSIONS || DEFAULT_DIMENSIONS);
}

function getPineconeClient() {
  if (!pinecone) {
    if (!process.env.PINECONE_API_KEY) {
      throw new Error("PINECONE_API_KEY is missing");
    }
    pinecone = new Pinecone({
      apiKey: process.env.PINECONE_API_KEY,
    });
  }
  return pinecone;
}

function getIndexHandle() {
  if (!indexInstance) {
    const client = getPineconeClient();
    const name = getIndexName();
    const host = process.env.PINECONE_HOST || undefined;
    indexInstance = client.index({ name, host });
  }
  return indexInstance;
}

// ==========================================
// PINECONE CONNECTION
// ==========================================

export function getVectorStore() {
  if (!chunkNamespace) {
    const index = getIndexHandle();
    chunkNamespace = index.namespace(getChunkNamespaceName());
    console.log("[RAG] Pinecone connected");
  }
  return chunkNamespace;
}

export function getManifestStore() {
  if (!manifestNamespace) {
    const index = getIndexHandle();
    manifestNamespace = index.namespace(getManifestNamespaceName());
  }
  return manifestNamespace;
}

// ==========================================
// UNIQUE REPORT ID
// ==========================================

export function createDocumentId(document) {
  return createHash("sha256")
    .update(
      JSON.stringify([
        document.company.toLowerCase().trim(),
        document.source,
        document.reportYear,
        process.env.GEMINI_EMBEDDING_MODEL || DEFAULT_EMBEDDING_MODEL,
        String(getExpectedDimensions()),
        getIndexName(),
        getChunkNamespaceName(),
        "chunk-1000-overlap-200-v1",
      ])
    )
    .digest("hex");
}

export function getManifestRecordId(documentId) {
  return `manifest:${documentId}`;
}

function createManifestMarkerVector(dimensions = getExpectedDimensions()) {
  const vector = new Array(dimensions).fill(0);
  vector[0] = 1;
  return vector;
}

function parseManifestChunkIds(documentId, metadata) {
  if (!metadata) return [];
  if (typeof metadata.chunkIndicesCsv === "string" && metadata.chunkIndicesCsv.length > 0) {
    return metadata.chunkIndicesCsv
      .split(",")
      .map((part) => Number(part.trim()))
      .filter(Number.isInteger)
      .map((idx) => `${documentId}-${idx}`);
  }
  if (Array.isArray(metadata.chunkIds)) {
    return metadata.chunkIds;
  }
  return [];
}

// ==========================================
// CHECK PINECONE DIMENSIONS
// ==========================================

export async function initializeVectorStore() {
  getVectorStore();
  getManifestStore();

  const client = getPineconeClient();
  const info = await client.describeIndex(getIndexName());
  const expectedDimensions = getExpectedDimensions();

  if (info.dimension !== expectedDimensions) {
    throw new Error(
      `Pinecone dimension mismatch: expected ${expectedDimensions}, found ${info.dimension}`
    );
  }

  if (info.metric && info.metric !== DEFAULT_METRIC) {
    throw new Error(
      `Pinecone metric mismatch: expected ${DEFAULT_METRIC}, found ${info.metric}`
    );
  }

  if (info.status && !info.status.ready) {
    throw new Error("Pinecone index is not ready");
  }

  console.log("[RAG] Index:", info.name);
  console.log("[RAG] Dimensions:", info.dimension);
  console.log("[RAG] Metric:", info.metric);

  return info;
}

// ==========================================
// BOUNDED RETRY HELPER
// ==========================================

export async function waitForCondition(checkFn, options = {}) {
  const maxAttempts = options.maxAttempts ?? 10;
  const delayMs = options.delayMs ?? 2000;
  const label = options.label || "Pinecone eventual consistency check";

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const ok = await checkFn(attempt);
    if (ok) {
      return true;
    }
    if (attempt < maxAttempts) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  throw new Error(`${label} timed out after ${maxAttempts} attempts.`);
}

// ==========================================
// CHECK INDEXING MANIFEST & CHUNK VECTORS
// ==========================================

export async function getReportManifest(documentId) {
  const manifests = getManifestStore();
  const manifestId = getManifestRecordId(documentId);
  const result = await manifests.fetch({ ids: [manifestId] });
  const record = result?.records?.[manifestId];
  return record?.metadata || null;
}

export async function verifyChunksExist(documentId, chunkIds) {
  if (!Array.isArray(chunkIds) || chunkIds.length === 0) {
    return false;
  }

  const store = getVectorStore();
  for (let i = 0; i < chunkIds.length; i += FETCH_BATCH_SIZE) {
    const ids = chunkIds.slice(i, i + FETCH_BATCH_SIZE);
    const result = await store.fetch({ ids });
    const records = result?.records || {};
    if (!ids.every((id) => Boolean(records[id]))) {
      return false;
    }
  }

  return true;
}

export async function isReportIndexed(documentId) {
  const manifest = await getReportManifest(documentId);

  if (!manifest || manifest.status !== "READY") {
    return false;
  }

  const expectedChunkCount = Number(manifest.expectedChunkCount);
  const expectedChunkIds = parseManifestChunkIds(documentId, manifest);

  if (
    !Number.isInteger(expectedChunkCount) ||
    expectedChunkCount < 1 ||
    expectedChunkIds.length !== expectedChunkCount
  ) {
    return false;
  }

  return verifyChunksExist(documentId, expectedChunkIds);
}

// ==========================================
// SAVE EMBEDDINGS
// ==========================================

export async function saveEmbeddings(documentId, embeddedChunks) {
  const store = getVectorStore();

  const records = embeddedChunks.map((chunk) => ({
    id: `${documentId}-${chunk.metadata.chunkIndex}`,
    values: chunk.embedding,
    metadata: {
      documentId,
      text: chunk.pageContent,
      company: chunk.metadata.company,
      title: chunk.metadata.title,
      source: chunk.metadata.source,
      reportYear: chunk.metadata.reportYear,
      pageNumber: chunk.metadata.pageNumber,
      chunkIndex: chunk.metadata.chunkIndex,
      type: chunk.metadata.type || "annual_report_chunk",
    },
  }));

  if (records.length === 0) return [];

  await store.upsert({ records });
  console.log(`[RAG] Stored ${records.length} vectors in Pinecone`);

  return records.map((record) => record.id);
}

// ==========================================
// MARK REPORT AS INDEXED (PINECONE MANIFEST)
// ==========================================

export async function markReportReady(documentId, document, chunkIds) {
  const manifests = getManifestStore();
  const manifestId = getManifestRecordId(documentId);

  const chunkIndicesCsv = chunkIds
    .map((id) => Number(String(id).split("-").pop()))
    .filter(Number.isInteger)
    .join(",");

  await manifests.upsert({
    records: [
      {
        id: manifestId,
        values: createManifestMarkerVector(),
        metadata: {
          type: "manifest",
          documentId,
          company: document.company,
          title: document.title,
          source: document.source,
          reportYear: document.reportYear,
          expectedChunkCount: chunkIds.length,
          chunkIndicesCsv,
          status: "READY",
          indexedAt: new Date().toISOString(),
        },
      },
    ],
  });

  await waitForCondition(
    async () => {
      const manifest = await getReportManifest(documentId);
      return Boolean(
        manifest &&
          manifest.status === "READY" &&
          Number(manifest.expectedChunkCount) === chunkIds.length
      );
    },
    {
      maxAttempts: 10,
      delayMs: 1500,
      label: "Pinecone manifest visibility check",
    }
  );
}

// ==========================================
// RESET CLIENT HANDLES
// ==========================================

export async function closeVectorStore() {
  pinecone = null;
  indexInstance = null;
  chunkNamespace = null;
  manifestNamespace = null;
}
