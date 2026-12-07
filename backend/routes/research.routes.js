import express from "express";
import authMiddleware from "../middleware/authMiddleware.cjs";
import {
  createResearch,
  getResearchHistory,
  getResearchById,
  deleteResearch,
} from "../controllers/research.controller.js";
import { streamResearch } from "../controllers/researchStream.controller.js";

const router = express.Router();

router.use(authMiddleware);

router.post("/", createResearch);
router.get("/", getResearchHistory);
router.get("/:id/events", streamResearch);
router.get("/:id", getResearchById);
router.delete("/:id", deleteResearch);

export default router;
