import {
  formatDuration,
  formatReportDate,
  getVerdictStyle,
} from "../../utils/reportFormatters.js";
import { getReportActionLabel } from "../../utils/historyUtils.js";

const EXECUTION_BADGE = {
  RUNNING: "badge-running",
  FINISHED: "badge-passed",
  FAILED: "badge-rejected",
};

const RESEARCH_BADGE = {
  PENDING: "badge-neutral",
  COMPLETED: "badge-passed",
  PARTIAL: "badge-warning",
  FAILED: "badge-rejected",
};

const VERDICT_BADGE = {
  positive: "badge-passed",
  warning: "badge-warning",
  neutral: "badge-warning",
  negative: "badge-rejected",
  unknown: "badge-neutral",
};

export default function ResearchHistoryCard({
  report,
  onOpen,
  onRequestDelete,
}) {
  const isRunning = report.executionStatus === "RUNNING";
  const initials = report.company
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("") || "C";

  const domainText = report.officialDomain
    ? report.officialDomain
    : isRunning
      ? "Company website discovery pending"
      : "Official website unavailable";

  const verdictStyle = getVerdictStyle(report.verdict);
  const actionLabel = getReportActionLabel(report.executionStatus);

  return (
    <article className="history-card">
      <div className="history-card-top">
        <div className="history-card-identity">
          <span className="history-company-avatar" aria-hidden="true">
            {initials}
          </span>
          <div className="history-card-titles">
            <h3>{report.company}</h3>
            <p className="history-card-domain">{domainText}</p>
          </div>
        </div>
      </div>

      <div className="history-card-badges">
        <span
          className={`history-badge ${
            EXECUTION_BADGE[report.executionStatus] || "badge-neutral"
          }`}
        >
          Execution: {report.executionStatus}
        </span>

        <span
          className={`history-badge ${
            RESEARCH_BADGE[report.researchStatus] || "badge-neutral"
          }`}
        >
          Research: {report.researchStatus}
        </span>

        <span
          className={`history-badge ${
            VERDICT_BADGE[verdictStyle] || "badge-neutral"
          }`}
        >
          Verdict: {report.verdict}
        </span>
      </div>

      <dl className="history-card-meta">
        <div>
          <dt>Created</dt>
          <dd>{formatReportDate(report.createdAt)}</dd>
        </div>
        {report.completedAt && (
          <div>
            <dt>Completed</dt>
            <dd>{formatReportDate(report.completedAt)}</dd>
          </div>
        )}
        {report.durationMs !== null && (
          <div>
            <dt>Research duration</dt>
            <dd>{formatDuration(report.durationMs)}</dd>
          </div>
        )}
      </dl>

      <div className="history-card-actions">
        <button
          type="button"
          className="button small"
          onClick={() => onOpen(report.id)}
        >
          {actionLabel}
        </button>

        <button
          type="button"
          className="button secondary small history-delete-button"
          disabled={isRunning}
          title={
            isRunning
              ? "Running research cannot be deleted"
              : `Delete ${report.company} research report`
          }
          onClick={(event) => onRequestDelete(report, event.currentTarget)}
        >
          Delete
        </button>
      </div>
    </article>
  );
}
