import test from "node:test";
import assert from "node:assert/strict";
import { createSSEParser } from "../src/utils/sseParser.js";
import {
  createInitialProgress,
  researchProgressReducer,
} from "../src/utils/researchProgressReducer.js";
import { formatResearchEvent } from "../src/utils/formatResearchEvent.js";
import { streamResearchEvents } from "../src/services/researchStreamService.js";

test("SSE parser handles fragmented frames, multiple frames, CRLF, heartbeats, and multiline data", () => {
  const events = [];
  let comments = 0;

  const push = createSSEParser(
    (evt) => events.push(evt),
    () => {
      comments += 1;
    }
  );

  push(": heartbeat\r\n\r\n");
  push("id: 1\r\nevent: progress\r\ndata: {\"a\":1}\r\n");
  push("\r\nid: 2\nevent: progress\ndata: line1\ndata: line2\n\n");

  assert.equal(comments, 1);
  assert.equal(events.length, 2);
  assert.equal(events[0].id, "1");
  assert.equal(events[0].event, "progress");
  assert.equal(events[0].data, '{"a":1}');
  assert.equal(events[1].id, "2");
  assert.equal(events[1].data, "line1\nline2");
});

test("streamResearchEvents handles split UTF-8, malformed JSON, and Authorization header without token in URL", async () => {
  globalThis.localStorage = {
    getItem: (k) => (k === "auth_token" ? "secret-jwt-token" : null),
  };

  let requestedUrl = "";
  let requestedHeaders = null;

  const encoder = new TextEncoder();
  const utf8Payload = encoder.encode(
    'id: 1\nevent: progress\ndata: {"id":1,"text":"₹100 Cr — Infosys"}\n\n'
  );
  const splitPoint = utf8Payload.findIndex((b) => b >= 0xe0) + 1;
  const part1 = utf8Payload.slice(0, splitPoint);
  const part2 = utf8Payload.slice(splitPoint);
  const badJson = encoder.encode("id: 2\nevent: progress\ndata: {bad-json\n\n");

  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(part1);
      controller.enqueue(part2);
      controller.enqueue(badJson);
      controller.close();
    },
  });

  const received = [];
  let connected = false;

  await streamResearchEvents({
    researchId: "6b15a698f8c23916f307fc63",
    lastEventId: 0,
    onConnected: () => {
      connected = true;
    },
    onEvent: (frame) => received.push(frame),
    fetchImpl: async (url, opts) => {
      requestedUrl = url;
      requestedHeaders = opts.headers;
      return {
        ok: true,
        status: 200,
        headers: new Headers({ "content-type": "text/event-stream; charset=utf-8" }),
        body: stream,
      };
    },
  });

  assert.equal(connected, true);
  assert.ok(!requestedUrl.includes("secret-jwt-token"));
  assert.equal(requestedHeaders.Authorization, "Bearer secret-jwt-token");
  assert.equal(received.length, 1);
  assert.equal(received[0].data.text, "₹100 Cr — Infosys");
});

test("researchProgressReducer handles agent lifecycle, retries, score 100 with verified=false, committee fallback, and replay gap", () => {
  let state = createInitialProgress();

  state = researchProgressReducer(state, {
    id: 1,
    type: "DOCUMENT_READY",
    data: { sample: true },
  });
  assert.equal(state.documentStatus, "COMPLETED");
  assert.equal(state.sample, true);

  state = researchProgressReducer(state, {
    id: 2,
    type: "AGENT_STARTED",
    data: { agent: "financial", attempt: 1 },
  });
  assert.equal(state.agents.financial.status, "RESEARCHING");

  state = researchProgressReducer(state, {
    id: 3,
    type: "VERIFICATION_FAILED",
    data: { agent: "financial", attempt: 1, verified: false, evidenceScore: 100 },
  });
  assert.equal(state.agents.financial.status, "REJECTED");
  assert.equal(state.agents.financial.verified, false);
  assert.equal(state.agents.financial.evidenceScore, 100);

  state = researchProgressReducer(state, {
    id: 4,
    type: "RETRY_STARTED",
    data: { agent: "financial", attempt: 2 },
  });
  assert.equal(state.agents.financial.status, "RETRYING");
  assert.equal(state.agents.financial.attempt, 2);
  assert.equal(state.agents.financial.evidenceScore, null);
  assert.equal(state.agents.financial.verified, null);

  state = researchProgressReducer(state, {
    id: 5,
    type: "COMMITTEE_SKIPPED",
    data: { usedLLM: false },
  });
  assert.equal(state.committeeStatus, "FALLBACK_REPORT");

  state = researchProgressReducer(state, { type: "REPLAY_GAP" });
  assert.equal(state.replayGap, true);

  assert.equal(
    formatResearchEvent({ type: "RETRY_STARTED", data: { agent: "financial", attempt: 2 } }),
    "Retrying Financial Agent — attempt 2/2"
  );
});
