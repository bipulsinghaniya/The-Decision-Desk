import { Link } from "react-router-dom";
import { formatReportDate } from "../../utils/reportFormatters.js";
import { DDSealSvg } from "../common/BrandLogo.jsx";
import { BusinessScoreHero } from "./BusinessScorecard.jsx";
import VerdictStamp from "./VerdictStamp.jsx";

export default function ReportHeader({ report, children }) {
  const symbol =
    report.financialSnapshot?.symbol || report.companyIdentity?.symbol || null;
  const exchange =
    report.financialSnapshot?.exchange ||
    report.companyIdentity?.exchange ||
    null;
  const currency =
    report.financialSnapshot?.currency ||
    report.companyIdentity?.currency ||
    null;
  const tickerLine = [symbol, exchange, currency].filter(Boolean).join(" | ");

  const businessOutlook = report.businessAssessment?.outlook || "UNKNOWN";
  const valuationStatus = report.valuationAssessment?.status || "UNAVAILABLE";
  const verdictWithheld = report.verdict === "INSUFFICIENT DATA";
  const outlook =
    report.businessOutlookLabel ||
    (typeof report.businessAssessment === "string"
      ? report.businessAssessment
      : report.businessAssessment?.outlook) ||
    "";
  const outlookNormalized = [
    "POSITIVE",
    "NEUTRAL",
    "NEGATIVE",
    "FAVORABLE",
    "MIXED",
    "UNFAVORABLE",
  ].includes(String(outlook).trim().toUpperCase())
    ? String(outlook).trim().toUpperCase()
    : "";
  const outlookLabel = outlookNormalized
    ? outlookNormalized.charAt(0) + outlookNormalized.slice(1).toLowerCase()
    : "";
  const verdictReason =
    report.verdictReason ||
    report.verdictRationale ||
    (verdictWithheld ? "Insufficient data for an investment verdict" : "");
  const openingClass = report.businessScorecard
    ? "report-opening report-opening-scored"
    : "report-opening";

  const watermarkTone =
    report.verdict === "INVEST"
      ? "watermark-invest"
      : report.verdict === "HOLD"
        ? "watermark-hold"
        : report.verdict === "AVOID"
          ? "watermark-avoid"
          : "watermark-emerald";

  return (
    <header className="report-hero" id="overview">
      <div className={`report-watermark ${watermarkTone}`} aria-hidden="true">
        <DDSealSvg size={320} decorative />
      </div>

      <div className="report-hero-top">
        <div className="report-identity">
          <p className="report-eyebrow">
            THE DECISION DESK · INVESTMENT RESEARCH
          </p>
          <h1>{report.company}</h1>
          <div className="report-meta-line">
            {tickerLine && <span className="report-ticker-pill">{tickerLine}</span>}
            {report.officialDomain && (
              <span className="report-domain">{report.officialDomain}</span>
            )}
            <span className="report-generated-at">
              {formatReportDate(report.completedAt)}
            </span>
          </div>
        </div>

        <div className="report-hero-actions no-print">
          <Link to="/dashboard" className="button secondary small">
            New Research
          </Link>
          <button
            type="button"
            onClick={() => window.print()}
            className="button small report-print-button"
          >
            Print / Save as PDF
          </button>
        </div>
      </div>

      <div className={openingClass}>
        <div className="report-opening-decision">
          <div className="report-decision">
            <div className="report-verdict-stack">
              <VerdictStamp verdict={report.verdict} size="large" />

              <div className="report-outlook-block">
                <span className="report-outlook-label">Business Outlook</span>
                <strong className="report-outlook-value">
                  {outlookLabel || businessOutlook}
                </strong>
              </div>
            </div>

            {verdictReason && (
              <p className="report-verdict-detail">{verdictReason}</p>
            )}

            <div className="report-status-row">
              <span className="report-status-pill">
                Valuation: <strong>{valuationStatus}</strong>
              </span>
              {verdictWithheld && (
                <span className="report-status-pill report-status-pill-warn">
                  Verdict withheld — insufficient data
                </span>
              )}
              {report.researchStatus === "PARTIAL" && (
                <span className="report-status-pill report-status-pill-warn">
                  Partial evidence coverage
                </span>
              )}
            </div>
          </div>
        </div>

        <BusinessScoreHero scorecard={report.businessScorecard} />
      </div>

      <div className="report-hero-summary">{children}</div>
    </header>
  );
}
