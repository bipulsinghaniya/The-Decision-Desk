import { Link } from "react-router-dom";
import { formatReportDate } from "../../utils/reportFormatters.js";

export default function ReportHeader({ report, children }) {
  const score = report.businessScorecard?.score;
  const hasScore =
    typeof score === "number" &&
    Number.isFinite(score) &&
    score >= 0 &&
    score <= 100;

  const evidenceCoverage = report.businessScorecard?.coverage;
  const isProvisional =
    hasScore &&
    (report.businessScorecard?.status === "PARTIAL" ||
      report.businessScorecard?.status === "PROVISIONAL");

  const decision = report.verdict || "WITHHELD";
  const verdictWithheld =
    decision === "INSUFFICIENT DATA" || decision === "WITHHELD";

  const verdictTone =
    decision === "INVEST"
      ? "tone-invest"
      : decision === "HOLD"
        ? "tone-hold"
        : decision === "AVOID"
          ? "tone-avoid"
          : "tone-withheld";

  const scoreTone = !hasScore
    ? "tone-withheld"
    : score >= 70
      ? "tone-invest"
      : score >= 45
        ? "tone-hold"
        : "tone-avoid";

  const verdictReason =
    report.verdictReason ||
    report.verdictRationale ||
    (verdictWithheld ? "Insufficient data for an investment verdict." : "");

  const researchStatusLabel =
    report.researchStatus === "COMPLETED"
      ? "Complete research"
      : report.researchStatus === "PARTIAL"
        ? "Partial research"
        : "No verified evidence";

  const hasExternalApiIssue = (report.limitations || []).some((item) =>
    /tavily|api|quota|rate limit|timeout|unavailable/i.test(String(item))
  );

  const valuationUnavailable =
    !report.valuationAssessment ||
    report.valuationAssessment.status === "UNAVAILABLE";

  return (
    <header className="report-hero" id="overview">
      {/* Top Bar */}
      <div className="report-hero-top">
        <p className="report-hero-brand">
          The Decision Desk · {report.company}
        </p>
        <span className="report-generated-at">
          {formatReportDate(report.completedAt)}
        </span>
      </div>

      {/* Main Content */}
      <div className="report-hero-main">
        {/* Left Section */}
        <div className="report-hero-left">
          <p className="report-verdict-eyebrow">Official Investment Verdict</p>

          <div
            className={`report-verdict-stamp ${verdictTone}`}
            aria-label={`Investment verdict: ${decision}`}
          >
            {decision}
          </div>

          <div className="report-status-row" style={{ marginTop: "12px" }}>
            <span className="report-status-pill">
              {researchStatusLabel}
            </span>
            {valuationUnavailable && (
              <span className="report-status-pill">
                Valuation unavailable
              </span>
            )}
            {verdictWithheld && (
              <span className="report-status-pill report-status-pill-warn">
                Investment verdict unavailable
              </span>
            )}
            {report.researchStatus !== "COMPLETED" && hasExternalApiIssue && (
              <span className="report-status-pill report-status-pill-warn">
                Partial source availability
              </span>
            )}
          </div>

          {verdictReason && (
            <p className="report-verdict-detail">{verdictReason}</p>
          )}

          <div className="report-hero-summary">{children}</div>
        </div>

        {/* Right Section */}
        <div className="report-hero-right">
          <aside
            className="report-hero-score-card"
            aria-labelledby="business-score-title"
          >
            <p id="business-score-title" className="report-score-card-label">
              Business Research Score
            </p>

            {hasScore ? (
              <>
                <div className={`report-score-card-value ${scoreTone}`}>
                  {score}
                  <span>/100</span>
                </div>

                <div className="report-score-progress-track">
                  <div
                    className={`report-score-progress-fill ${scoreTone}`}
                    style={{ width: `${score}%` }}
                  />
                </div>
              </>
            ) : (
              <p className="report-score-unavailable">Score unavailable</p>
            )}

            {evidenceCoverage != null && (
              <p className="report-score-coverage">
                {evidenceCoverage}% evidence coverage
                {isProvisional ? " · Provisional" : ""}
              </p>
            )}
          </aside>

          <Link
            to="/dashboard"
            className="report-hero-btn-primary no-print"
          >
            New Research
          </Link>

          <button
            type="button"
            onClick={() => window.print()}
            className="report-hero-btn-secondary no-print"
          >
            Print / Save as PDF
          </button>
        </div>
      </div>
    </header>
  );
}
