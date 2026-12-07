import { Link } from "react-router-dom";
import { formatReportDate, getVerdictStyle } from "../../utils/reportFormatters.js";
import { BusinessScoreHero } from "./BusinessScorecard.jsx";

export default function ReportHeader({
  report,
  children,
}) {
  const verdictStyle = getVerdictStyle(report.verdict);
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

  return (
    <header className="report-hero" id="overview">
      <div className="report-hero-top">
        <div>
          <p className="report-eyebrow">CAPITALGRAPH / RESEARCH REPORT</p>
          <h1>{report.company}</h1>
          {tickerLine && <p className="report-ticker-line">{tickerLine}</p>}
          {report.officialDomain && (
            <p className="report-domain">{report.officialDomain}</p>
          )}
        </div>

        <div className="report-hero-actions no-print">
          <Link to="/dashboard" className="button secondary small">
            Back to Dashboard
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
        <div className="report-opening-summary">
          <div className="report-decision">
            {verdictWithheld ? (
              <div className="report-outlook">
                <small>Business assessment</small>
                <h2>
                  {outlookLabel
                    ? `${outlookLabel} business outlook`
                    : "Business research"}
                </h2>
              </div>
            ) : (
              <div className={`report-verdict verdict-${verdictStyle}`}>
                <small>Investment verdict</small>
                <h2>{report.verdict}</h2>
                {verdictReason && (
                  <p className="report-verdict-detail">{verdictReason}</p>
                )}
              </div>
            )}

            <div className="report-assessment-pills">
              {!verdictWithheld && (
                <div className="report-assessment-box">
                  <small>Business Assessment</small>
                  <strong>{businessOutlook}</strong>
                </div>
              )}
              <div className="report-assessment-box">
                <small>Valuation Assessment</small>
                <strong>{valuationStatus}</strong>
              </div>
            </div>

            {report.researchStatus === "PARTIAL" && (
              <p className="report-coverage" role="note">
                Partial research. Some areas did not have enough verified evidence.
              </p>
            )}
          </div>

          {children}
        </div>

        <BusinessScoreHero scorecard={report.businessScorecard} />
      </div>

      {verdictWithheld && (
        <div className="report-verdict-note">
          <strong>Investment verdict withheld</strong>
          {verdictReason && <p>{verdictReason}</p>}
        </div>
      )}

      {report.sampleReport && (
        <p className="report-warning" role="note">
          This research uses a sample of the annual report (20-chunk subset) and
          does not represent complete annual report coverage.
        </p>
      )}

      <p className="report-generated-at">
        Generated: {formatReportDate(report.completedAt)}
      </p>
    </header>
  );
}
