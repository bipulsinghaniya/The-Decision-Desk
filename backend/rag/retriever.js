import { embedQuery } from "./embeddings.js";
import { getVectorStore, isReportIndexed } from "./vectorStore.js";

export async function retrieveRelevantChunks(query, documentId, options = {}) {
  const topK = Number(options.topK ?? process.env.RAG_TOP_K ?? 10);

  if (!Number.isInteger(topK) || topK < 1 || topK > 50) {
    throw new Error("Invalid topK");
  }

  if (!documentId || typeof documentId !== "string") {
    throw new Error("Invalid documentId");
  }

  if (!(await isReportIndexed(documentId))) {
    throw new Error("Report is not fully indexed");
  }

  const store = getVectorStore();
  const queryVector = await embedQuery(query);

  console.log(`[RAG] Retrieving top ${topK} chunks`);

  const results = await store.query({
    vector: queryVector,
    topK,
    includeMetadata: true,
    includeValues: false,
    filter: {
      $and: [
        { documentId: { $eq: documentId } },
        { type: { $ne: "manifest" } },
      ],
    },
  });

  const chunks = (results.matches || [])
    .filter((match) => match?.metadata?.type !== "manifest")
    .map((match) => {
      const { text, ...metadata } = match.metadata || {};

      return {
        pageContent: text,
        metadata,
        score: match.score,
      };
    });

  console.log(`[RAG] Retrieved ${chunks.length} chunks`);

  return chunks;
}

export function buildResearchContext(chunks) {
  return chunks
    .map((chunk, index) =>
      `
[EVIDENCE ${index + 1}]

Company: ${chunk.metadata.company}

Report: ${chunk.metadata.title}

Year: ${chunk.metadata.reportYear}

PDF Page: ${chunk.metadata.pageNumber}

Source: ${chunk.metadata.source}

Content:
${chunk.pageContent}
      `.trim()
    )
    .join("\n\n---\n\n");
}
