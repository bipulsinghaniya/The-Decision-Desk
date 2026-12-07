import { useCallback, useEffect, useRef, useState } from "react";
import { getResearchById } from "../services/researchService";
import { useResearchStream } from "./useResearchStream";

const FALLBACK_POLL_INTERVAL = 3000;
const LIVE_SAFETY_POLL_INTERVAL = 15000;
const MAX_CONSECUTIVE_FAILURES = 3;

export function useResearch(
  researchId,
  {
    fetcher = getResearchById,
    fallbackPollInterval = FALLBACK_POLL_INTERVAL,
    liveSafetyPollInterval = LIVE_SAFETY_POLL_INTERVAL,
  } = {}
) {
  const [research, setResearch] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  const inFlightRef = useRef(false);
  const consecutiveFailuresRef = useRef(0);

  const streamEnabled = Boolean(
    researchId && research?.executionStatus === "RUNNING"
  );

  const { progress, connectionStatus, terminalStatus } = useResearchStream(
    researchId,
    streamEnabled
  );

  const connectionStatusRef = useRef(connectionStatus);
  connectionStatusRef.current = connectionStatus;

  const refreshNow = useCallback(
    async (signal) => {
      if (!researchId || inFlightRef.current) {
        return null;
      }

      inFlightRef.current = true;
      try {
        const result = await fetcher(researchId, { signal });
        consecutiveFailuresRef.current = 0;
        setResearch(result);
        setLoading(false);
        setError("");
        return result;
      } catch (err) {
        if (signal?.aborted) {
          return null;
        }

        setLoading(false);
        const status = err?.response?.status;

        if (status === 404) {
          setError("Research report not found.");
          return { stop: true };
        }
        if (status === 401) {
          setError("Your session has expired.");
          return { stop: true };
        }
        if (status === 403) {
          setError("Access denied.");
          return { stop: true };
        }
        if (status === 400) {
          setError("Invalid research ID.");
          return { stop: true };
        }
        if (status === 429) {
          setError("Rate limit exceeded. Retrying shortly...");
          return null;
        }

        consecutiveFailuresRef.current += 1;
        if (consecutiveFailuresRef.current >= MAX_CONSECUTIVE_FAILURES) {
          setError("Unable to retrieve research status. Please retry.");
          return { stop: true };
        }

        setError("Connection interrupted. Reconnecting...");
        return null;
      } finally {
        inFlightRef.current = false;
      }
    },
    [researchId, fetcher]
  );

  useEffect(() => {
    if (!researchId) {
      setResearch(null);
      setLoading(false);
      setError("Invalid research ID.");
      return undefined;
    }

    let cancelled = false;
    let timer = null;
    const controller = new AbortController();

    consecutiveFailuresRef.current = 0;
    setResearch(null);
    setLoading(true);
    setError("");

    async function poll() {
      const result = await refreshNow(controller.signal);
      if (cancelled || controller.signal.aborted) {
        return;
      }

      if (result?.stop) {
        return;
      }

      if (result?.executionStatus === "RUNNING" || result === null) {
        const delay =
          connectionStatusRef.current === "LIVE"
            ? liveSafetyPollInterval
            : fallbackPollInterval;
        timer = setTimeout(poll, delay);
      } else if (
        result &&
        !["FINISHED", "FAILED"].includes(result.executionStatus)
      ) {
        setError("Unexpected research status.");
      }
    }

    poll();

    return () => {
      cancelled = true;
      controller.abort();
      if (timer) {
        clearTimeout(timer);
      }
    };
  }, [
    researchId,
    retryKey,
    refreshNow,
    fallbackPollInterval,
    liveSafetyPollInterval,
  ]);

  // Immediately fetch authoritative MongoDB state on terminal SSE event.
  useEffect(() => {
    if (!terminalStatus || !researchId) {
      return undefined;
    }
    const controller = new AbortController();
    refreshNow(controller.signal);
    return () => {
      controller.abort();
    };
  }, [terminalStatus, researchId, refreshNow]);

  function retry() {
    setRetryKey((previous) => previous + 1);
  }

  return {
    research,
    loading,
    error,
    retry,
    progress,
    connectionStatus,
  };
}
