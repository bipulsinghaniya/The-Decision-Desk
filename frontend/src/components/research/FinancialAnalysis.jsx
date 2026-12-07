import ReportSection from "./ReportSection.jsx";
import { CitationText } from "./CitationText.jsx";

export default function FinancialAnalysis({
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
      id="financial"
      title="Financial Analysis"
      subtitle="Committee synthesis, supported financial claims, and verified details"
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
          Verified financial analysis is unavailable.
        </p>
      ) : (
        <>
          {supportedClaims.length > 0 && (
            <div className="report-subsection">
              <h3>Supported Financial Claims</h3>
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
                Agent-generated financial analysis (may contain unverified details)
              </summary>
              <p className="report-note">
                This section shows the underlying Financial Agent output. Only
                claims listed in Supported Claims and Evidence Explorer passed
                claim-level verification.
              </p>

              <div className="analysis-detail-grid">
                {analysis.revenueAnalysis && (
                  <article className="analysis-detail-card">
                    <h4>Revenue Analysis</h4>
                    <p>{analysis.revenueAnalysis}</p>
                  </article>
                )}
                {analysis.profitabilityAnalysis && (
                  <article className="analysis-detail-card">
                    <h4>Profitability Analysis</h4>
                    <p>{analysis.profitabilityAnalysis}</p>
                  </article>
                )}
                {analysis.debtAnalysis && (
                  <article className="analysis-detail-card">
                    <h4>Debt &amp; Financial Stability</h4>
                    <p>{analysis.debtAnalysis}</p>
                  </article>
                )}
                {analysis.cashFlowAnalysis && (
                  <article className="analysis-detail-card">
                    <h4>Cash Flow Analysis</h4>
                    <p>{analysis.cashFlowAnalysis}</p>
                  </article>
                )}
              </div>

              <div className="analysis-lists-grid">
                {Array.isArray(analysis.strengths) &&
                  analysis.strengths.length > 0 && (
                    <div>
                      <h4>Strengths</h4>
                      <ul className="report-list">
                        {analysis.strengths.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                {Array.isArray(analysis.weaknesses) &&
                  analysis.weaknesses.length > 0 && (
                    <div>
                      <h4>Weaknesses</h4>
                      <ul className="report-list">
                        {analysis.weaknesses.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                {Array.isArray(analysis.missingInformation) &&
                  analysis.missingInformation.length > 0 && (
                    <div>
                      <h4>Missing Information</h4>
                      <ul className="report-list">
                        {analysis.missingInformation.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
              </div>
            </details>
          ) : (
            !summary && (
              <p className="report-unavailable">
                Verified financial analysis is unavailable.
              </p>
            )
          )}
        </>
      )}
    </ReportSection>
  );
}
