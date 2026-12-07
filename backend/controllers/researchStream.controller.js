import mongoose from "mongoose";
import Research from "../models/research.model.js";
import {
  getResearchEvents,
  hasReplayGap,
  subscribeToResearch,
  reserveSseSlot,
} from "../services/researchProgressService.js";

const TERMINAL_EVENTS = new Set(["RESEARCH_COMPLETED", "RESEARCH_FAILED"]);
const HEARTBEAT_INTERVAL_MS = 15000;
const MAX_STREAM_LIFETIME_MS = 10 * 60 * 1000;

export async function streamResearch(req, res, next) {
  let unsubscribe = null;
  let heartbeat = null;
  let lifetimeTimer = null;
  let releaseSse = null;
  let closed = false;

  function cleanup() {
    if (closed) {
      return;
    }
    closed = true;

    unsubscribe?.();
    unsubscribe = null;

    if (heartbeat) {
      clearInterval(heartbeat);
      heartbeat = null;
    }

    if (lifetimeTimer) {
      clearTimeout(lifetimeTimer);
      lifetimeTimer = null;
    }

    releaseSse?.();
    releaseSse = null;
  }

  function closeStream() {
    cleanup();
    if (!res.writableEnded) {
      res.end();
    }
  }

  function writeFrame(frame) {
    if (closed || res.destroyed || res.writableEnded) {
      return false;
    }
    const accepted = res.write(frame);
    if (!accepted) {
      cleanup();
      res.destroy();
      return false;
    }
    return true;
  }

  function writeEvent(event) {
    const frame =
      `id: ${event.id}\n` +
      `event: progress\n` +
      `data: ${JSON.stringify(event)}\n\n`;
    return writeFrame(frame);
  }

  req.on("close", cleanup);
  res.on("close", cleanup);
  res.on("error", cleanup);

  try {
    const userId = req.user?._id || req.user?.id;
    if (!userId || !mongoose.isValidObjectId(userId)) {
      cleanup();
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const researchId = req.params.id;
    if (
      typeof researchId !== "string" ||
      !/^[a-f0-9]{24}$/i.test(researchId) ||
      !mongoose.isValidObjectId(researchId)
    ) {
      cleanup();
      return res.status(400).json({
        success: false,
        message: "Invalid research ID",
      });
    }

    const lastEventId = Number(req.get("Last-Event-ID") || 0);
    if (!Number.isSafeInteger(lastEventId) || lastEventId < 0) {
      cleanup();
      return res.status(400).json({
        success: false,
        message: "Invalid event cursor",
      });
    }

    const research = await Research.findOne({
      _id: researchId,
      userId,
    })
      .select("executionStatus")
      .lean();

    if (closed) {
      return;
    }

    if (!research) {
      cleanup();
      return res.status(404).json({
        success: false,
        message: "Research not found",
      });
    }

    releaseSse = reserveSseSlot(userId);
    if (!releaseSse) {
      cleanup();
      return res.status(429).json({
        success: false,
        message: "Too many active live streams. Please close another tab.",
      });
    }

    res.status(200);
    res.set({
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    res.flushHeaders();

    if (research.executionStatus !== "RUNNING") {
      writeFrame(
        "event: status\n" +
          `data: ${JSON.stringify({
            executionStatus: research.executionStatus,
          })}\n\n`
      );
      closeStream();
      return;
    }

    let cursor = lastEventId;

    function deliver(event) {
      if (event.id <= cursor) {
        return;
      }
      if (!writeEvent(event)) {
        return;
      }
      cursor = event.id;
      if (TERMINAL_EVENTS.has(event.type)) {
        closeStream();
      }
    }

    unsubscribe = subscribeToResearch(researchId, deliver);

    if (hasReplayGap(researchId, cursor)) {
      writeFrame(
        "event: replay_gap\n" +
          `data: ${JSON.stringify({
            reason: "history_unavailable",
            afterId: cursor,
          })}\n\n`
      );
    }

    // Replay buffered events synchronously right after subscribing.
    const bufferedEvents = getResearchEvents(researchId, cursor);
    for (const event of bufferedEvents) {
      if (closed) {
        break;
      }
      deliver(event);
    }

    if (closed) {
      return;
    }

    heartbeat = setInterval(() => {
      if (closed || res.writableEnded || res.destroyed) {
        cleanup();
        return;
      }
      writeFrame(": heartbeat\n\n");
    }, HEARTBEAT_INTERVAL_MS);
    heartbeat.unref?.();

    lifetimeTimer = setTimeout(() => {
      closeStream();
    }, MAX_STREAM_LIFETIME_MS);
    lifetimeTimer.unref?.();

    // Recheck authoritative MongoDB status after subscribing.
    const latest = await Research.findOne({
      _id: researchId,
      userId,
    })
      .select("executionStatus")
      .lean();

    if (!closed && latest && latest.executionStatus !== "RUNNING") {
      writeFrame(
        "event: status\n" +
          `data: ${JSON.stringify({
            executionStatus: latest.executionStatus,
          })}\n\n`
      );
      closeStream();
    }
  } catch (error) {
    cleanup();
    if (res.headersSent) {
      if (!res.writableEnded) {
        res.end();
      }
      return;
    }
    next(error);
  }
}
