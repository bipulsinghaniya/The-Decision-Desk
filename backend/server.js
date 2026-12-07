import "./config/env.js";
import connectDB from "./config/db.cjs";
import { connectRedis } from "./config/redis.cjs";
import {
  ensureResearchIndexes,
  recoverInterruptedResearch,
} from "./services/researchRecoveryService.js";
import app from "./app.cjs";

const PORT = process.env.PORT || 5000;

async function start() {
  await connectDB();
  await connectRedis();
  await ensureResearchIndexes();
  await recoverInterruptedResearch();
  app.listen(PORT, () => {
    console.log(`[Server] Running on port ${PORT}`);
  });
}

start().catch((err) => {
  console.error("Failed to start server:", err.message);
  process.exit(1);
});
