import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { RESEARCH_EVENTS } from "../config/researchEvents.js";
import {
  initializeResearchProgress,
  publishResearchEvent,
  getResearchEvents,
  hasReplayGap,
  subscribeToResearch,
  cleanupResearchProgress,
  reserveSseSlot,
  getSseConnectionCounts,
  MAX_SSE_PER_USER,
  resetResearchProgressForTests,
} from "../services/researchProgressService.js";

describe("Research Progress Service (Offline)", () => {
  beforeEach(() => {
    resetResearchProgressForTests();
  });

  it("assigns monotonic IDs, isolates by researchId, and replays after cursor", () => {
    initializeResearchProgress("job-1");
    initializeResearchProgress("job-2");

    const e1 = publishResearchEvent("job-1", RESEARCH_EVENTS.RESEARCH_STARTED);
    const e2 = publishResearchEvent("job-1", RESEARCH_EVENTS.AGENT_STARTED, {
      agent: "financial",
      attempt: 1,
    });
    const other = publishResearchEvent("job-2", RESEARCH_EVENTS.RESEARCH_STARTED);

    assert.equal(e1.id, 1);
    assert.equal(e2.id, 2);
    assert.equal(other.id, 1);

    assert.equal(getResearchEvents("job-1", 0).length, 2);
    assert.deepEqual(
      getResearchEvents("job-1", 1).map((e) => e.id),
      [2]
    );
    assert.equal(getResearchEvents("job-2", 0).length, 1);
  });

  it("rejects events after terminal event and sanitizes unknown fields/secrets", () => {
    const e = publishResearchEvent("job-3", RESEARCH_EVENTS.AGENT_COMPLETED, {
      agent: "market",
      attempt: 1,
      status: "SUCCESS",
      apiKey: "SECRET_KEY",
      prompt: "INTERNAL_PROMPT",
      rawEvidence: "RAW_PDF",
    });

    assert.deepEqual(e.data, {
      agent: "market",
      attempt: 1,
      status: "SUCCESS",
    });

    const term = publishResearchEvent(
      "job-3",
      RESEARCH_EVENTS.RESEARCH_COMPLETED,
      { status: "PARTIAL", verdict: "INSUFFICIENT DATA" }
    );
    assert.ok(term);

    const dup = publishResearchEvent(
      "job-3",
      RESEARCH_EVENTS.RESEARCH_COMPLETED
    );
    assert.equal(dup, null);
  });

  it("bounds event history and detects replay gaps", () => {
    for (let i = 0; i < 160; i++) {
      publishResearchEvent("job-bound", RESEARCH_EVENTS.AGENT_STARTED, {
        agent: "financial",
        attempt: 1,
      });
    }

    const events = getResearchEvents("job-bound", 0);
    assert.equal(events.length, 150);
    assert.equal(events[0].id, 11);
    assert.equal(hasReplayGap("job-bound", 5), true);
    assert.equal(hasReplayGap("job-bound", 10), false);
  });

  it("cleans up expired completed jobs without evicting active jobs", () => {
    publishResearchEvent("active-job", RESEARCH_EVENTS.RESEARCH_STARTED);
    publishResearchEvent("done-job", RESEARCH_EVENTS.RESEARCH_COMPLETED);

    cleanupResearchProgress(Date.now() + 11 * 60 * 1000);

    assert.equal(getResearchEvents("active-job", 0).length, 1);
    assert.equal(getResearchEvents("done-job", 0).length, 0);
  });

  it("isolates subscriber exceptions", () => {
    const received = [];
    const unsub1 = subscribeToResearch("job-sub", () => {
      throw new Error("Broken client");
    });
    const unsub2 = subscribeToResearch("job-sub", (evt) => {
      received.push(evt.id);
    });

    const evt = publishResearchEvent(
      "job-sub",
      RESEARCH_EVENTS.DOCUMENT_PREPARING
    );
    assert.ok(evt);
    assert.deepEqual(received, [1]);

    unsub1();
    unsub2();
  });

  it("enforces per-user SSE connection limits and single release", () => {
    const r1 = reserveSseSlot("user-1");
    const r2 = reserveSseSlot("user-1");
    assert.ok(r1);
    assert.ok(r2);
    assert.equal(MAX_SSE_PER_USER, 2);
    assert.equal(reserveSseSlot("user-1"), null);

    r1();
    r1(); // idempotent
    assert.equal(getSseConnectionCounts().global, 1);
    r2();
    assert.equal(getSseConnectionCounts().global, 0);
  });
});
