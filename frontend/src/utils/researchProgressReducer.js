const AGENTS = ["financial", "market", "news", "risk"];

export function createInitialProgress() {
  return {
    documentStatus: "WAITING",
    officialDomain: null,
    committeeStatus: "WAITING",
    reportStatus: "WAITING",
    executionStatus: "RUNNING",
    replayGap: false,
    verificationStarted: false,
    sample: false,
    agents: Object.fromEntries(
      AGENTS.map((agent) => [
        agent,
        {
          status: "WAITING",
          attempt: 0,
          analysisReady: false,
          evidenceScore: null,
          verified: null,
        },
      ])
    ),
    activity: [],
  };
}

export function researchProgressReducer(state, event) {
  if (event.type === "REPLAY_GAP") {
    return {
      ...state,
      replayGap: true,
    };
  }

  const data = event.data || {};

  const next = {
    ...state,
    activity: [...state.activity, event].slice(-100),
  };

  switch (event.type) {
    case "COMPANY_RESOLVED":
      next.officialDomain = data.officialDomain || null;
      break;
    case "DOCUMENT_PREPARING":
      next.documentStatus = "PREPARING";
      break;
    case "DOCUMENT_READY":
      next.documentStatus = "COMPLETED";
      next.sample = Boolean(data.sample);
      break;
    case "DOCUMENT_FAILED":
      next.documentStatus = "UNAVAILABLE";
      break;
    case "COMMITTEE_STARTED":
      next.committeeStatus = "RUNNING";
      break;
    case "COMMITTEE_COMPLETED":
      next.committeeStatus = "COMPLETED";
      break;
    case "COMMITTEE_SKIPPED":
      next.committeeStatus = "FALLBACK_REPORT";
      break;
    case "COMMITTEE_FAILED":
      next.committeeStatus = "FAILED";
      break;
    case "REPORT_SAVING":
      next.reportStatus = "SAVING";
      break;
    case "RESEARCH_COMPLETED":
      next.reportStatus = "COMPLETED";
      next.executionStatus = "FINISHED";
      break;
    case "RESEARCH_FAILED":
      next.executionStatus = "FAILED";
      break;
    default:
      break;
  }

  const agent = data.agent;
  if (!AGENTS.includes(agent)) {
    return next;
  }

  const current = state.agents[agent];

  if (data.attempt && data.attempt < current.attempt) {
    return state;
  }

  const statusMap = {
    AGENT_STARTED: "RESEARCHING",
    AGENT_COMPLETED: "ANALYSIS_READY",
    AGENT_FAILED: "FAILED",
    VERIFICATION_STARTED: "VERIFYING",
    VERIFICATION_PASSED: "VERIFIED",
    VERIFICATION_FAILED: "REJECTED",
    RETRY_STARTED: "RETRYING",
  };

  const status = statusMap[event.type];
  if (!status) {
    return next;
  }

  if (["VERIFYING", "VERIFIED", "REJECTED", "RETRYING"].includes(status)) {
    next.verificationStarted = true;
  }

  const newAttempt = Boolean(data.attempt && data.attempt > current.attempt);

  next.agents = {
    ...state.agents,
    [agent]: {
      ...current,
      status,
      analysisReady: current.analysisReady || status === "ANALYSIS_READY",
      attempt: data.attempt ?? current.attempt,
      evidenceScore:
        typeof data.evidenceScore === "number"
          ? data.evidenceScore
          : newAttempt
            ? null
            : current.evidenceScore,
      verified:
        typeof data.verified === "boolean"
          ? data.verified
          : newAttempt
            ? null
            : current.verified,
    },
  };

  return next;
}
