import mongoose from "mongoose";
import Research from "../models/research.model.js";
import { researchRequestSchema } from "../schemas/researchRequestSchema.js";
import {
  reserveResearchSlot,
  releaseResearchSlot,
  startBackgroundResearch,
} from "../services/researchExecutionService.js";

function getUserId(req) {
  const raw = req.user?._id || req.user?.id;
  if (!raw || !mongoose.isValidObjectId(raw)) {
    return null;
  }
  return raw;
}

function validResearchId(id) {
  return (
    typeof id === "string" &&
    /^[a-f0-9]{24}$/i.test(id) &&
    mongoose.isValidObjectId(id)
  );
}

function sanitizeVerificationForResponse(verification) {
  if (!verification) return null;
  const supportedClaims = (verification.claims || []).filter(
    (claim) => claim.status === "SUPPORTED"
  );
  return {
    agent: verification.agent,
    verified: verification.verified === true,
    evidenceScore: verification.evidenceScore ?? 0,
    supportedClaims,
    issueCount: (verification.issues || []).length,
    issues: verification.issues || [],
    summary: verification.summary || "",
    failureType: verification.failureType || null,
  };
}

export async function createResearch(req, res, next) {
  let slot = null;
  let handedOff = false;
  let createdResearch = null;

  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const validation = researchRequestSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid research input",
        errors: validation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const { company } = validation.data;

    const existing = await Research.exists({
      userId,
      executionStatus: "RUNNING",
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message: "You already have a research job running.",
      });
    }

    slot = reserveResearchSlot();
    if (!slot) {
      res.set("Retry-After", "30");
      return res.status(503).json({
        success: false,
        message: "Research engine is busy. Please try again shortly.",
      });
    }

    createdResearch = await Research.create({
      userId,
      company,
      officialDomain: null,
      executionStatus: "RUNNING",
      researchStatus: "PENDING",
      committeeStatus: "PENDING",
      companyDiscovery: {
        status: "PENDING",
        sources: [],
      },
    });

    startBackgroundResearch(createdResearch._id, slot);
    handedOff = true;

    return res.status(202).json({
      success: true,
      message: "Research started successfully",
      data: {
        researchId: createdResearch._id,
        company: createdResearch.company,
        executionStatus: createdResearch.executionStatus,
        researchStatus: createdResearch.researchStatus,
        createdAt: createdResearch.createdAt,
      },
    });
  } catch (error) {
    if (createdResearch && !handedOff) {
      try {
        await Research.updateOne(
          {
            _id: createdResearch._id,
            executionStatus: "RUNNING",
          },
          {
            $set: {
              executionStatus: "FAILED",
              researchStatus: "FAILED",
              committeeStatus: "FAILED",
              errorMessage: "Research could not be started.",
              completedAt: new Date(),
            },
          }
        );
      } catch (cleanupError) {
        console.error(
          "[Research] Creation cleanup failed:",
          cleanupError?.name
        );
      }
    }

    if (error?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "You already have a research job running.",
      });
    }

    return next(error);
  } finally {
    if (slot && !handedOff) {
      releaseResearchSlot(slot);
    }
  }
}

export async function getResearchHistory(req, res, next) {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const rawPage = Number(req.query.page ?? 1);
    const rawLimit = Number(req.query.limit ?? 10);

    if (
      !Number.isSafeInteger(rawPage) ||
      rawPage < 1 ||
      rawPage > 10000 ||
      !Number.isSafeInteger(rawLimit) ||
      rawLimit < 1 ||
      rawLimit > 50
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid pagination parameters",
      });
    }

    const page = rawPage;
    const limit = rawLimit;
    const filter = { userId };

    const [reports, total] = await Promise.all([
      Research.find(filter)
        .select(
          "company officialDomain executionStatus researchStatus committeeStatus verdict durationMs createdAt completedAt"
        )
        .sort({
          createdAt: -1,
          _id: -1,
        })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      Research.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      data: reports,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    return next(error);
  }
}

export async function getResearchById(req, res, next) {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const { id } = req.params;
    if (!validResearchId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid research ID",
      });
    }

    const research = await Research.findOne({
      _id: id,
      userId,
    }).lean();

    if (!research) {
      return res.status(404).json({
        success: false,
        message: "Research not found",
      });
    }

    // Prevent rejected agent analysis from being displayed as verified.
    const safeAgentResults = {};
    for (const [agent, result] of Object.entries(research.agentResults || {})) {
      const verified =
        research.verificationResults?.[agent]?.verified === true;

      safeAgentResults[agent] = {
        verified,
        status: result?.status || "FAILED",
        analysis: verified ? result?.analysis || null : null,
        limitations: result?.limitations || [],
      };
    }

    const safeVerificationResults = {};
    for (const [agent, verification] of Object.entries(
      research.verificationResults || {}
    )) {
      safeVerificationResults[agent] =
        sanitizeVerificationForResponse(verification);
    }

    return res.status(200).json({
      success: true,
      data: {
        ...research,
        agentResults: safeAgentResults,
        verificationResults: safeVerificationResults,
      },
    });
  } catch (error) {
    return next(error);
  }
}

export async function deleteResearch(req, res, next) {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const { id } = req.params;
    if (!validResearchId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid research ID",
      });
    }

    const deleted = await Research.findOneAndDelete({
      _id: id,
      userId,
      executionStatus: {
        $ne: "RUNNING",
      },
    });

    if (deleted) {
      return res.status(200).json({
        success: true,
        message: "Research deleted successfully",
      });
    }

    const running = await Research.exists({
      _id: id,
      userId,
      executionStatus: "RUNNING",
    });

    if (running) {
      return res.status(409).json({
        success: false,
        message: "Running research cannot be deleted",
      });
    }

    return res.status(404).json({
      success: false,
      message: "Research not found",
    });
  } catch (error) {
    return next(error);
  }
}
