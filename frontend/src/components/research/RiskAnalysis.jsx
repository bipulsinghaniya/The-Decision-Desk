import ReportSection from "./ReportSection.jsx";
import { CitationText } from "./CitationText.jsx";
import { safeExternalUrl } from "../../utils/safeExternalUrl.js";

const SEVERITY_CLASS = {
  LOW: "badge-passed",
  MEDIUM: "badge-warning",
  HIGH: "badge-rejected",
  UNKNOWN: "badge-neutral",
};

export default function RiskAnalysis({
  agent,
  summary = "",
  evidence = [],
  onSelectCitation,
}) {
  const verified = agent?.verified === true;
  const analysis = verified ? agent.analysis : null;
  const supportedClaims = verified ? agent.supportedClaims || [] : [];

  return (
    <ReportSection
      id="risk"
      title="Risk Assessment"
      subtitle="Identified risks, severity categories, and supported risk claims"
    >
      {summary ? (
        <div className="report-summary-block">
          <CitationText
            text={summary}
            evidence={evidence}
            onSelectCitation={onSelectCitation}
          />
        </div>
      ) : null}

      {!verified ? (
        <p className="report-unavailable">
          Verified risk analysis is unavailable.
        </p>
      ) : (
        <>
          {supportedClaims.length > 0 && (
            <div className="report-subsection">
              <h3>Supported Risk Claims</h3>
              <ul className="report-list">
                {supportedClaims.map((claim, index) => (
                  <li key={index}>{claim.claim}</li>
                ))}
              </ul>
            </div>
          )}

          {analysis ? (
            <details className="agent-details-disclosure">
              <summary>
                Agent-generated risk assessment (may contain unverified details)
              </summary>
              <p className="report-note">
                This section shows the underlying Risk Agent output. Only claims
                listed in Supported Claims and Evidence Explorer passed
                claim-level verification.
              </p>

              {analysis.overallRisk && (
                <div className="overall-risk-row">
                  <span>Overall risk level:</span>
                  <span
                    className={`verification-badge ${
                      SEVERITY_CLASS[analysis.overallRisk] || "badge-neutral"
                    }`}
                  >
                    {analysis.overallRisk}
                  </span>
                </div>
              )}

              {Array.isArray(analysis.risks) && analysis.risks.length > 0 && (
                <div className="analysis-detail-grid">
                  {analysis.risks.map((risk, i) => {
                    const severity = risk.severity || "UNKNOWN";
                    const sourceUrl = safeExternalUrl(risk.source);
                    return (
                      <article key={i} className="analysis-detail-card">
                        <div className="news-item-header">
                          <h4>{risk.category}</h4>
                          <span
                            className={`verification-badge ${
                              SEVERITY_CLASS[severity] || "badge-neutral"
                            }`}
                          >
                            Severity: {severity}
                          </span>
                        </div>
                        <p>{risk.description}</p>
                        {risk.impact && (
                          <p>
                            <strong>Impact:</strong> {risk.impact}
                          </p>
                        )}
                        {risk.mitigation && (
                          <p>
                            <strong>Mitigation:</strong> {risk.mitigation}
                          </p>
                        )}
                        {sourceUrl ? (
                          <a
                            href={sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="source-link"
                          >
                            Open source
                          </a>
                        ) : (
                          risk.source && (
                            <p className="report-note">Source: {risk.source}</p>
                          )
                        )}
                      </article>
                    );
                  })}
                </div>
              )}

              {Array.isArray(analysis.missingInformation) &&
                analysis.missingInformation.length > 0 && (
                  <div className="report-subsection">
                    <h4>Missing Information</h4>
                    <ul className="report-list">
                      {analysis.missingInformation.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
            </details>
          ) : (
            !summary && (
              <p className="report-unavailable">
                Verified risk analysis is unavailable.
              </p>
            )
          )}
        </>
      )}
    </ReportSection>
  );
}
