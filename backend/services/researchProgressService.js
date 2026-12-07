import { EventEmitter } from "node:events";
import { RESEARCH_EVENTS } from "../config/researchEvents.js";

const emitter = new EventEmitter();
const jobs = new Map();

const MAX_EVENTS_PER_JOB = 150;
const COMPLETED_JOB_TTL = 10 * 60 * 1000;
const MAX_RETAINED_JOBS = 100;

export const MAX_SSE_PER_USER = 2;
export const MAX_SSE_GLOBAL = 20;

let activeGlobalSse = 0;
const activeUserSse = new Map();

const VALID_AGENTS = new Set(["financial", "market", "news", "risk"]);
const VALID_TYPES = new Set(Object.values(RESEARCH_EVENTS));
const TERMINAL_EVENTS = new Set([
  RESEARCH_EVENTS.RESEARCH_COMPLETED,
  RESEARCH_EVENTS.RESEARCH_FAILED,
]);
const VALID_STATUSES = new Set([
  "SUCCESS",
  "PARTIAL",
  "FAILED",
  "COMPLETED",
  "INSUFFICIENT_DATA",
  "FINISHED",
]);
const VALID_VERDICTS = new Set([
  "INVEST",
  "HOLD",
  "AVOID",
  "INSUFFICIENT DATA",
]);

function sanitizeEventData(data = {}) {
  const safe = {};

  if (VALID_AGENTS.has(data.agent)) {
    safe.agent = data.agent;
  }

  if (
    Number.isInteger(data.attempt) &&
    data.attempt >= 1 &&
    data.attempt <= 2
  ) {
    safe.attempt = data.attempt;
  }

  if (Number.isFinite(data.evidenceScore)) {
    safe.evidenceScore = Math.max(0, Math.min(100, data.evidenceScore));
  }

  if (typeof data.verified === "boolean") {
    safe.verified = data.verified;
  }

  if (typeof data.sample === "boolean") {
    safe.sample = data.sample;
  }

  if (typeof data.usedLLM === "boolean") {
    safe.usedLLM = data.usedLLM;
  }

  if (VALID_STATUSES.has(data.status)) {
    safe.status = data.status;
  }

  if (VALID_VERDICTS.has(data.verdict)) {
    safe.verdict = data.verdict;
  }

  if (
    Number.isSafeInteger(data.supportedClaimCount) &&
    data.supportedClaimCount >= 0
  ) {
    safe.supportedClaimCount = data.supportedClaimCount;
  }

  if (
    typeof data.officialDomain === "string" &&
    /^[a-z0-9.-]{1,253}$/i.test(data.officialDomain.trim())
  ) {
    safe.officialDomain = data.officialDomain.trim().toLowerCase();
  }

  if (
    typeof data.symbol === "string" &&
    /^[A-Z0-9^.=_-]{1,24}$/i.test(data.symbol.trim())
  ) {
    safe.symbol = data.symbol.trim().toUpperCase();
  }

  if (
    typeof data.currency === "string" &&
    /^[A-Z]{2,8}$/i.test(data.currency.trim())
  ) {
    safe.currency = data.currency.trim().toUpperCase();
  }

  if (
    Number.isSafeInteger(data.availableMetricCount) &&
    data.availableMetricCount >= 0
  ) {
    safe.availableMetricCount = data.availableMetricCount;
  }

  return safe;
}

export function reserveSseSlot(userId) {
  const userKey = String(userId);
  const currentUserCount = activeUserSse.get(userKey) || 0;

  if (activeGlobalSse >= MAX_SSE_GLOBAL || currentUserCount >= MAX_SSE_PER_USER) {
    return null;
  }

  activeGlobalSse += 1;
  activeUserSse.set(userKey, currentUserCount + 1);

  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeGlobalSse = Math.max(0, activeGlobalSse - 1);
    const count = activeUserSse.get(userKey) || 0;
    if (count <= 1) {
      activeUserSse.delete(userKey);
    } else {
      activeUserSse.set(userKey, count - 1);
    }
  };
}

export function getSseConnectionCounts() {
  return {
    global: activeGlobalSse,
    users: activeUserSse.size,
  };
}

export function initializeResearchProgress(researchId) {
  const key = String(researchId);

  if (!jobs.has(key)) {
    jobs.set(key, {
      nextId: 1,
      events: [],
      completedAt: null,
    });
  }
}

export function publishResearchEvent(researchId, type, data = {}) {
  try {
    if (!VALID_TYPES.has(type)) {
      return null;
    }

    const key = String(researchId);
    initializeResearchProgress(key);

    const job = jobs.get(key);
    if (job.completedAt !== null) {
      return null;
    }

    const event = {
      id: job.nextId++,
      researchId: key,
      type,
      timestamp: new Date().toISOString(),
      data: sanitizeEventData(data),
    };

    job.events.push(event);

    if (job.events.length > MAX_EVENTS_PER_JOB) {
      job.events.shift();
    }

    if (TERMINAL_EVENTS.has(type)) {
      job.completedAt = Date.now();
    }

    for (const listener of emitter.listeners(key)) {
      try {
        listener(event);
      } catch (error) {
        console.error(
          "[Research Events] Subscriber failed:",
          error?.name || "UnknownError"
        );
      }
    }

    return event;
  } catch (error) {
    console.error(
      "[Research Events] Publishing failed:",
      error?.name || "UnknownError"
    );
    return null;
  }
}

export function getResearchEvents(researchId, afterId = 0) {
  const job = jobs.get(String(researchId));
  if (!job) {
    return [];
  }
  return job.events.filter((event) => event.id > afterId);
}

export function hasReplayGap(researchId, afterId = 0) {
  const job = jobs.get(String(researchId));
  if (!job) {
    return afterId > 0;
  }
  if (job.events.length === 0) {
    return job.nextId > 1 && afterId < job.nextId - 1;
  }
  const earliestId = job.events[0].id;
  return earliestId > afterId + 1;
}

export function hasJobHistory(researchId) {
  return jobs.has(String(researchId));
}

export function subscribeToResearch(researchId, listener) {
  const key = String(researchId);
  emitter.on(key, listener);
  return () => {
    emitter.off(key, listener);
  };
}

export function cleanupResearchProgress(now = Date.now()) {
  for (const [key, job] of jobs) {
    if (
      job.completedAt !== null &&
      now - job.completedAt > COMPLETED_JOB_TTL &&
      emitter.listenerCount(key) === 0
    ) {
      jobs.delete(key);
    }
  }

  if (jobs.size > MAX_RETAINED_JOBS) {
    for (const [key, job] of jobs) {
      if (jobs.size <= MAX_RETAINED_JOBS) {
        break;
      }
      if (job.completedAt !== null && emitter.listenerCount(key) === 0) {
        jobs.delete(key);
      }
    }
  }
}

export function resetResearchProgressForTests() {
  jobs.clear();
  emitter.removeAllListeners();
}

const cleanupTimer = setInterval(() => cleanupResearchProgress(), 60 * 1000);
cleanupTimer.unref?.();
