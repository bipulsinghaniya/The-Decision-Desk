import ReportSection from "./ReportSection.jsx";
import { CitationText } from "./CitationText.jsx";

export default function ExecutiveSummary({ report, onSelectCitation }) {
  const hasSummary = Boolean(report.executiveSummary.trim());
  const hasReasons = report.keyReasons.length > 0;
  const hasConclusion = Boolean(report.conclusion.trim());

  return (
    <ReportSection id="executive-summary" title="Executive Summary">
      {report.usedLLM === false && (
        <p className="report-fallback-banner" role="note">
          The committee used a fallback summary because too little evidence
          was verified for a full synthesis.
        </p>
      )}

      {!report.hasFinalReport && (
        <p className="report-unavailable">
          Committee final report is unavailable for this research run.
        </p>
      )}

      {hasSummary ? (
        <div className="report-summary-block">
          <CitationText
            text={report.executiveSummary}
            evidence={report.evidence}
            onSelectCitation={onSelectCitation}
          />
        </div>
      ) : (
        report.hasFinalReport && (
          <p className="report-unavailable">Executive summary is unavailable.</p>
        )
      )}

      {hasReasons && (
        <div className="report-subsection">
          <h3>Key Reasons</h3>
          <ul className="report-list">
            {report.keyReasons.map((reason, index) => (
              <li key={index}>
                <CitationText
                  text={reason}
                  evidence={report.evidence}
                  onSelectCitation={onSelectCitation}
                />
              </li>
            ))}
          </ul>
        </div>
      )}

      {hasConclusion && (
        <div className="report-subsection">
          <h3>Committee Conclusion</h3>
          <p>
            <CitationText
              text={report.conclusion}
              evidence={report.evidence}
              onSelectCitation={onSelectCitation}
            />
          </p>
        </div>
      )}
    </ReportSection>
  );
}
