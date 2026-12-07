import { useEffect, useRef } from "react";
import { deriveLiveStages } from "../utils/liveStageMapper.js";

const CONNECTION_LABELS = {
  LIVE: "Live updates",
  RECONNECTING: "Reconnecting",
  FALLBACK: "Checking periodically",
  UNAVAILABLE: "Checking periodically",
  COMPLETED: "Opening report",
};

export default function LiveResearchProgress({
  progress,
  connectionStatus = "IDLE",
  research = null,
  following = false,
  onFollowingChange,
}) {
  const { stages, activeIndex, hasEvents } = deriveLiveStages(progress, research);
  const activeStage = stages.find((stage) => stage.status === "active");
  const completedCount = stages.filter((stage) => stage.status === "completed").length;
  const activeSectionRef = useRef(null);
  const lastFollowedIndex = useRef(0);

  useEffect(() => {
    const section = activeSectionRef.current;
    if (!section || !hasEvents || !following || activeIndex <= lastFollowedIndex.current) {
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      lastFollowedIndex.current = activeIndex;
      section.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
        block: "start",
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeIndex, following, hasEvents]);

  return (
    <section className="research-pipeline" aria-labelledby="research-pipeline-title">
      <header className="research-pipeline-header">
        <div>
          <h2 id="research-pipeline-title">Committee pipeline</h2>
          <p role="status">
            {activeStage
              ? hasEvents ? activeStage.label : "Waiting for the first update"
              : "Opening your saved report"}
          </p>
        </div>
        <div className="research-pipeline-controls">
          <span className={`stream-status stream-${connectionStatus.toLowerCase()}`}>
            {CONNECTION_LABELS[connectionStatus] || "Connecting"}
          </span>
          {onFollowingChange && (
            <button
              type="button"
              className="research-follow-toggle"
              aria-pressed={following}
              onClick={() => onFollowingChange(!following)}
            >
              Auto-scroll
            </button>
          )}
        </div>
        <div className="research-pipeline-meter">
          <progress
            aria-label="Completed research sections"
            value={completedCount}
            max={stages.length}
          />
          <span>{completedCount} of {stages.length} sections complete</span>
        </div>
      </header>

      <ol className="research-pipeline-sections">
        {stages.map((stage, index) => {
          const active = stage.status === "active";
          const complete = stage.status === "completed";

          return (
            <li
              className={`research-pipeline-section research-pipeline-${stage.status} live-progress-anchor`}
              ref={active ? activeSectionRef : undefined}
              aria-current={active ? "step" : undefined}
              key={stage.id}
            >
              <div className="research-pipeline-section-head">
                <h3>
                  <span className="research-pipeline-number">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  {stage.label}
                </h3>
                <span className="research-pipeline-state">
                  {complete ? "Complete" : active ? "In progress" : "Waiting"}
                </span>
              </div>
              {(active || stage.details.length > 0) && (
                <div className="research-pipeline-section-body">
                  {active && <p>{hasEvents ? stage.description : "Research is in progress."}</p>}
                  {stage.details.length > 0 && (
                    <ul>
                      {stage.details.map((detail) => <li key={detail}>{detail}</li>)}
                    </ul>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
