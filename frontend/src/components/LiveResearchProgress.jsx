import { useEffect, useRef } from "react";
import {
  Building2,
  CheckCircle2,
  Cpu,
  FileCheck2,
  FileText,
  Scale,
  SearchCheck,
} from "lucide-react";
import { deriveLiveStages } from "../utils/liveStageMapper.js";

const CONNECTION_LABELS = {
  LIVE: "Live updates",
  RECONNECTING: "Reconnecting",
  FALLBACK: "Checking periodically",
  UNAVAILABLE: "Checking periodically",
  COMPLETED: "Opening report",
};

const STAGE_ICONS = {
  company_discovery: Building2,
  intelligence_gathering: SearchCheck,
  multi_agent_analysis: Cpu,
  evidence_verification: FileCheck2,
  committee_evaluation: Scale,
  final_report_generation: FileText,
};

function SegmentedSpinner() {
  return (
    <svg
      className="stage-buffering-spinner"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <g stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
        <line x1="12" y1="2.5" x2="12" y2="5.5" opacity="1" />
        <line x1="18.7" y1="5.3" x2="16.6" y2="7.4" opacity="0.85" />
        <line x1="21.5" y1="12" x2="18.5" y2="12" opacity="0.7" />
        <line x1="18.7" y1="18.7" x2="16.6" y2="16.6" opacity="0.55" />
        <line x1="12" y1="21.5" x2="12" y2="18.5" opacity="0.4" />
        <line x1="5.3" y1="18.7" x2="7.4" y2="16.6" opacity="0.28" />
        <line x1="2.5" y1="12" x2="5.5" y2="12" opacity="0.18" />
        <line x1="5.3" y1="5.3" x2="7.4" y2="7.4" opacity="0.12" />
      </g>
    </svg>
  );
}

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
              ? hasEvents
                ? activeStage.label
                : "Waiting for the first update"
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
            aria-label="Completed research stages"
            value={completedCount}
            max={stages.length}
          />
          <span>
            {completedCount} of {stages.length} stages complete
          </span>
        </div>
      </header>

      <ol className="research-pipeline-rows">
        {stages.map((stage) => {
          const active = stage.status === "active";
          const complete = stage.status === "completed";
          const StageIcon = STAGE_ICONS[stage.id] || FileText;

          return (
            <li
              key={stage.id}
              ref={active ? activeSectionRef : undefined}
              aria-current={active ? "step" : undefined}
              className={`research-pipeline-row research-pipeline-${stage.status} live-progress-anchor`}
            >
              <div className="pipeline-row-left">
                <span className="pipeline-row-icon" aria-hidden="true">
                  <StageIcon size={17} />
                </span>
                <div className="pipeline-row-copy">
                  <span className="pipeline-row-title">{stage.label}</span>
                  {stage.details.length > 0 && (
                    <span className="pipeline-row-detail">
                      {stage.details.join(" · ")}
                    </span>
                  )}
                </div>
              </div>

              <div className="pipeline-row-status">
                {complete ? (
                  <>
                    <CheckCircle2
                      size={16}
                      className="pipeline-status-check"
                      aria-hidden="true"
                    />
                    <span>Completed</span>
                  </>
                ) : active ? (
                  <>
                    <SegmentedSpinner />
                    <span>Processing…</span>
                  </>
                ) : (
                  <>
                    <span className="pipeline-status-dot" aria-hidden="true" />
                    <span>Pending</span>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
