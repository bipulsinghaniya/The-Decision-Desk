import Research from "../models/research.model.js";
import { runResearchWorkflow } from "../graph/workflow.js";
import { buildResearchSnapshot } from "./researchPersistenceService.js";
import { discoverCompany } from "./companyDiscoveryService.js";
import { isBlockedDomain } from "../utils/urlSecurity.js";
import {
  initializeResearchProgress,
  publishResearchEvent,
} from "./researchProgressService.js";
import { RESEARCH_EVENTS } from "../config/researchEvents.js";

const DISCOVERY_ERROR_MESSAGES = {
  NOT_FOUND:
    "We could not identify the company's official website. Please enter a more specific company name.",
  AMBIGUOUS:
    "Multiple companies match this name. Please enter the full company name.",
  FAILED:
    "Unable to identify the company's official website right now. Please try again.",
};

export const DEFAULT_MAX_CHUNKS = 20;
export const MAX_ACTIVE_RESEARCH = 1;

const activeJobs = new Set();

export function reserveResearchSlot() {
  if (activeJobs.size >= MAX_ACTIVE_RESEARCH) {
    return null;
  }

  const slot = Symbol("research-job");
  activeJobs.add(slot);
  return slot;
}

export function releaseResearchSlot(slot) {
  activeJobs.delete(slot);
}

export function getActiveResearchCount() {
  return activeJobs.size;
}

export async function executeResearch(
  researchId,
  {
    ResearchModel = Research,
    workflow = runResearchWorkflow,
    discover = discoverCompany,
    publishEvent = publishResearchEvent,
    initProgress = initializeResearchProgress,
  } = {}
) {
  const startedAt = Date.now();

  try {
    const research = await ResearchModel.findOne({
      _id: researchId,
      executionStatus: "RUNNING",
    });

    if (!research) {
      return;
    }

    initProgress(researchId);
    publishEvent(researchId, RESEARCH_EVENTS.RESEARCH_STARTED);

    let officialDomain = research.officialDomain || null;

    if (!officialDomain) {
      publishEvent(researchId, RESEARCH_EVENTS.DISCOVERING_COMPANY);

      const discovery = await discover(research.company);
      const discoveryStatus = discovery?.status || "FAILED";

      if (
        discoveryStatus !== "RESOLVED" ||
        !discovery?.officialDomain ||
        isBlockedDomain(discovery.officialDomain)
      ) {
        await ResearchModel.updateOne(
          {
            _id: researchId,
            executionStatus: "RUNNING",
          },
          {
            $set: {
              executionStatus: "FAILED",
              researchStatus: "FAILED",
              committeeStatus: "FAILED",
              companyDiscovery: {
                status:
                  discoveryStatus === "RESOLVED" ? "FAILED" : discoveryStatus,
                sources: Array.isArray(discovery?.sources)
                  ? discovery.sources.slice(0, 5)
                  : [],
              },
              errorMessage:
                DISCOVERY_ERROR_MESSAGES[discoveryStatus] ||
                DISCOVERY_ERROR_MESSAGES.FAILED,
              durationMs: Date.now() - startedAt,
              completedAt: new Date(),
            },
          },
          { runValidators: true }
        );

        publishEvent(researchId, RESEARCH_EVENTS.RESEARCH_FAILED);
        return;
      }

      officialDomain = discovery.officialDomain;

      await ResearchModel.updateOne(
        {
          _id: researchId,
          executionStatus: "RUNNING",
        },
        {
          $set: {
            officialDomain,
            companyDiscovery: {
              status: "RESOLVED",
              sources: Array.isArray(discovery.sources)
                ? discovery.sources.slice(0, 5)
                : [],
            },
          },
        },
        { runValidators: true }
      );

      publishEvent(researchId, RESEARCH_EVENTS.COMPANY_RESOLVED, {
        officialDomain,
      });
    }

    const state = await workflow({
      company: research.company,
      officialDomain,
      maxChunks: DEFAULT_MAX_CHUNKS,
      onProgress: (type, data) => {
        publishEvent(researchId, type, data);
      },
    });

    publishEvent(researchId, RESEARCH_EVENTS.REPORT_SAVING);

    const snapshot = buildResearchSnapshot(state, Date.now() - startedAt);

    const update = await ResearchModel.updateOne(
      {
        _id: researchId,
        executionStatus: "RUNNING",
      },
      {
        $set: snapshot,
      },
      {
        runValidators: true,
      }
    );

    if (update.matchedCount !== 1) {
      console.warn(
        "[Research] Completion record was not updated:",
        String(researchId)
      );
      publishEvent(researchId, RESEARCH_EVENTS.RESEARCH_FAILED);
      return;
    }

    publishEvent(researchId, RESEARCH_EVENTS.RESEARCH_COMPLETED, {
      status: state.status,
      verdict: state.finalReport?.verdict,
    });

    console.log("[Research] Workflow finished:", String(researchId));
  } catch (error) {
    console.error("[Research] Execution failed:", {
      researchId: String(researchId),
      name: error?.name || "UnknownError",
    });

    try {
      await ResearchModel.updateOne(
        {
          _id: researchId,
          executionStatus: "RUNNING",
        },
        {
          $set: {
            executionStatus: "FAILED",
            researchStatus: "FAILED",
            committeeStatus: "FAILED",
            errorMessage: "Research execution failed. Please try again.",
            durationMs: Date.now() - startedAt,
            completedAt: new Date(),
          },
        },
        {
          runValidators: true,
        }
      );
    } finally {
      publishEvent(researchId, RESEARCH_EVENTS.RESEARCH_FAILED);
    }
  }
}

export function startBackgroundResearch(researchId, slot) {
  setImmediate(() => {
    executeResearch(researchId)
      .catch((error) => {
        console.error(
          "[Research] Background persistence failure:",
          error?.name || "UnknownError"
        );
      })
      .finally(() => {
        releaseResearchSlot(slot);
      });
  });
}
