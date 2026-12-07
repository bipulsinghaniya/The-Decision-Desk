require("dotenv").config();
const connectDB = require("./config/db");
const { connectRedis } = require("./config/redis");
const {
  ensureResearchIndexes,
  recoverInterruptedResearch,
} = require("./services/researchRecoveryService");
const app = require("./app");

const PORT = process.env.PORT || 5000;

async function start() {
  await connectDB();
  await connectRedis();
  await ensureResearchIndexes();
  await recoverInterruptedResearch();
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

start().catch((err) => {
  console.error("Failed to start server:", err.message);
  process.exit(1);
});
