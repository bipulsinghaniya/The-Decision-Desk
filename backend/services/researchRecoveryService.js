import Research from "../models/research.model.js";

export async function ensureResearchIndexes() {
  await Research.createIndexes();
}

export async function recoverInterruptedResearch() {
  const result = await Research.updateMany(
    {
      executionStatus: "RUNNING",
    },
    {
      $set: {
        executionStatus: "FAILED",
        researchStatus: "FAILED",
        committeeStatus: "FAILED",
        errorMessage:
          "Research was interrupted by a server restart. Please start a new research.",
        completedAt: new Date(),
      },
    }
  );

  console.log("[Research Recovery] Interrupted jobs:", result.modifiedCount);

  return result.modifiedCount;
}
