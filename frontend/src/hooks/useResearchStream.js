import { useEffect, useReducer, useState } from "react";
import { streamResearchEvents } from "../services/researchStreamService.js";
import {
  createInitialProgress,
  researchProgressReducer,
} from "../utils/researchProgressReducer.js";

const MAX_RECONNECTS = 3;
const TERMINAL_EVENTS = new Set(["RESEARCH_COMPLETED", "RESEARCH_FAILED"]);

export function useResearchStream(
  researchId,
  enabled = true,
  { streamFn = streamResearchEvents } = {}
) {
  const [progress, dispatch] = useReducer(
    (state, action) => {
      if (action.type === "RESET") {
        return createInitialProgress();
      }
      return researchProgressReducer(state, action);
    },
    undefined,
    createInitialProgress
  );

  const [connectionStatus, setConnectionStatus] = useState("IDLE");
  const [terminalStatus, setTerminalStatus] = useState(null);

  useEffect(() => {
    dispatch({ type: "RESET" });
    setTerminalStatus(null);

    if (!researchId || !enabled) {
      setConnectionStatus("IDLE");
      return undefined;
    }

    let stopped = false;
    let terminal = false;
    let cursor = 0;
    let reconnects = 0;
    let timer = null;
    let activeController = null;

    async function connect() {
      if (stopped || terminal) {
        return;
      }

      const controller = new AbortController();
      activeController = controller;

      setConnectionStatus(reconnects === 0 ? "CONNECTING" : "RECONNECTING");

      try {
        await streamFn({
          researchId,
          lastEventId: cursor,
          signal: controller.signal,
          onConnected: () => {
            if (!stopped) {
              reconnects = 0;
              setConnectionStatus("LIVE");
            }
          },
          onEvent: (frame) => {
            if (stopped || terminal) {
              return;
            }

            if (frame.event === "replay_gap") {
              dispatch({ type: "REPLAY_GAP" });
              return;
            }

            if (frame.event === "status") {
              const status = frame.data?.executionStatus;
              if (["FINISHED", "FAILED"].includes(status)) {
                terminal = true;
                setTerminalStatus(status);
                setConnectionStatus("COMPLETED");
                controller.abort();
              }
              return;
            }

            if (frame.event !== "progress") {
              return;
            }

            const event = frame.data;
            const id = Number(frame.id);

            if (
              !event ||
              !Number.isSafeInteger(id) ||
              id <= cursor ||
              event.id !== id ||
              event.researchId !== String(researchId)
            ) {
              return;
            }

            cursor = id;
            dispatch(event);

            if (TERMINAL_EVENTS.has(event.type)) {
              terminal = true;
              setTerminalStatus(
                event.type === "RESEARCH_COMPLETED" ? "FINISHED" : "FAILED"
              );
              setConnectionStatus("COMPLETED");
              controller.abort();
            }
          },
        });
      } catch (error) {
        if (stopped || terminal) {
          return;
        }

        if ([400, 401, 403, 404, 429].includes(error?.status)) {
          setConnectionStatus("UNAVAILABLE");
          return;
        }
      }

      if (stopped || terminal) {
        return;
      }

      if (reconnects >= MAX_RECONNECTS) {
        setConnectionStatus("FALLBACK");
        return;
      }

      const delay = 1000 * 2 ** reconnects;
      reconnects += 1;
      setConnectionStatus("RECONNECTING");
      timer = setTimeout(connect, delay);
    }

    connect();

    return () => {
      stopped = true;
      activeController?.abort();
      if (timer) {
        clearTimeout(timer);
      }
    };
  }, [researchId, enabled, streamFn]);

  return {
    progress,
    connectionStatus,
    terminalStatus,
  };
}
