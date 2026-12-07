import { Link } from "react-router-dom";
import { getReportActionLabel } from "../../utils/historyUtils.js";
import { formatReportDate } from "../../utils/reportFormatters.js";
import { extractReportScore } from "../../utils/dashboardStats.js";

function getRecentStatusBadge(item) {
  const exec = String(item?.executionStatus || "").toUpperCase();
  const res = String(item?.researchStatus || "").toUpperCase();

  if (exec === "RUNNING") {
    return { label: "Running", tone: "running" };
  }
  if (exec === "FAILED") {
    return { label: "Failed", tone: "failed" };
  }
  if (exec === "FINISHED" && res === "PARTIAL") {
    return { label: "Partial", tone: "partial" };
  }
  if (exec === "FINISHED") {
    return { label: "Completed", tone: "completed" };
  }
  return { label: exec || "Unknown", tone: "neutral" };
}

export default function RecentResearch({
  reports = [],
  loading = false,
  error = "",
}) {
  const recent = Array.isArray(reports) ? reports.slice(0, 5) : [];

  return (
    <section className="dashboard-card" aria-labelledby="recent-research-title">
      <div className="dashboard-section-head">
        <h2 id="recent-research-title">Recent Research</h2>
        <Link to="/history" className="dashboard-view-all">
          View All
        </Link>
      </div>

      {loading ? (
        <p className="muted">Loading recent research...</p>
      ) : error ? (
        <p className="muted">{error}</p>
      ) : recent.length === 0 ? (
        <div className="recent-empty-state">
          <p className="recent-empty-title">Start your first research</p>
          <p className="muted">
            Search for any public company above to generate an evidence-backed report.
          </p>
        </div>
      ) : (
        <div className="recent-research-list">
          {recent.map((item) => {
            const id = item?._id || item?.id;
            const status = getRecentStatusBadge(item);
            const score = extractReportScore(item);
            const actionLabel = getReportActionLabel(item?.executionStatus);

            return (
              <article key={id || item.company} className="recent-research-row">
                <div className="recent-research-main">
                  <strong>{item.company || "Unknown company"}</strong>
                  <span className="recent-research-date">
                    {formatReportDate(item.completedAt || item.createdAt)}
                  </span>
                </div>

                <div className="recent-research-meta">
                  <span className={`recent-status-badge status-${status.tone}`}>
                    {status.label}
                  </span>

                  <span className="recent-research-score">
                    {score !== null ? `${score}/100` : "—"}
                  </span>

                  {id && (
                    <Link
                      to={`/research/${id}`}
                      className="recent-research-action"
                    >
                      {actionLabel}
                    </Link>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
