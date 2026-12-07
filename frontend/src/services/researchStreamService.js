import { createSSEParser } from "../utils/sseParser.js";

const API_BASE_URL = (
  import.meta.env?.VITE_API_BASE_URL || "http://localhost:5000/api"
).replace(/\/+$/, "");

const CONNECT_TIMEOUT_MS = 15000;
const IDLE_TIMEOUT_MS = 45000;

export async function streamResearchEvents({
  researchId,
  lastEventId = 0,
  signal,
  onEvent,
  onConnected,
  fetchImpl = fetch,
  connectTimeoutMs = CONNECT_TIMEOUT_MS,
  idleTimeoutMs = IDLE_TIMEOUT_MS,
}) {
  const token = localStorage.getItem("auth_token");

  if (!token) {
    const error = new Error("Authentication required");
    error.status = 401;
    throw error;
  }

  const headers = {
    Accept: "text/event-stream",
    Authorization: `Bearer ${token}`,
  };

  if (lastEventId > 0) {
    headers["Last-Event-ID"] = String(lastEventId);
  }

  const internalController = new AbortController();
  const onAbort = () => internalController.abort();
  if (signal) {
    if (signal.aborted) {
      internalController.abort();
    } else {
      signal.addEventListener("abort", onAbort, { once: true });
    }
  }

  const connectTimer = setTimeout(() => {
    internalController.abort();
  }, connectTimeoutMs);

  let response;
  try {
    response = await fetchImpl(
      `${API_BASE_URL}/research/${encodeURIComponent(researchId)}/events`,
      {
        method: "GET",
        headers,
        signal: internalController.signal,
        cache: "no-store",
        redirect: "error",
      }
    );
  } finally {
    clearTimeout(connectTimer);
  }

  if (!response.ok) {
    if (signal) {
      signal.removeEventListener("abort", onAbort);
    }
    const error = new Error("Unable to connect to research stream");
    error.status = response.status;
    throw error;
  }

  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("text/event-stream") || !response.body) {
    if (signal) {
      signal.removeEventListener("abort", onAbort);
    }
    throw new Error("Invalid streaming response");
  }

  onConnected?.();

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let idleTimer = null;

  function resetIdleTimer() {
    if (idleTimer) {
      clearTimeout(idleTimer);
    }
    idleTimer = setTimeout(() => {
      internalController.abort();
    }, idleTimeoutMs);
  }

  const parser = createSSEParser(
    (frame) => {
      resetIdleTimer();
      let payload;
      try {
        payload = JSON.parse(frame.data);
      } catch {
        return;
      }

      onEvent({
        event: frame.event,
        id: frame.id,
        data: payload,
      });
    },
    () => {
      resetIdleTimer();
    }
  );

  resetIdleTimer();

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) {
        const remaining = decoder.decode();
        if (remaining) {
          parser(remaining);
        }
        break;
      }

      resetIdleTimer();
      parser(decoder.decode(value, { stream: true }));
    }
  } finally {
    if (idleTimer) {
      clearTimeout(idleTimer);
    }
    if (signal) {
      signal.removeEventListener("abort", onAbort);
    }
    try {
      await reader.cancel();
    } catch {
      // Connection may already be closed.
    }
    reader.releaseLock();
  }
}
