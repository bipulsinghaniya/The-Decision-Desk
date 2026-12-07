import ReportSection from "./ReportSection.jsx";
import { CitationText } from "./CitationText.jsx";

export default function MarketAnalysis({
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
      id="market"
      title="Market Analysis"
      subtitle="Competitive positioning, industry trends, and supported market claims"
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
          Verified market analysis is unavailable.
        </p>
      ) : (
        <>
          {supportedClaims.length > 0 && (
            <div className="report-subsection">
              <h3>Supported Market Claims</h3>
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
                Agent-generated market analysis (may contain unverified details)
              </summary>
              <p className="report-note">
                This section shows the underlying Market Agent output. Only
                claims listed in Supported Claims and Evidence Explorer passed
                claim-level verification.
              </p>

              {analysis.marketPosition && (
                <div className="report-subsection">
                  <h4>Market Position</h4>
                  <p>{analysis.marketPosition}</p>
                </div>
              )}

              {Array.isArray(analysis.competitors) &&
                analysis.competitors.length > 0 && (
                  <div className="report-subsection">
                    <h4>Competitor Analysis</h4>
                    <div className="analysis-detail-grid">
                      {analysis.competitors.map((comp, i) => (
                        <article key={i} className="analysis-detail-card">
                          <h5>{comp.name}</h5>
                          <p>{comp.analysis}</p>
                        </article>
                      ))}
                    </div>
                  </div>
                )}

              <div className="analysis-lists-grid">
                {Array.isArray(analysis.competitiveAdvantages) &&
                  analysis.competitiveAdvantages.length > 0 && (
                    <div>
                      <h4>Competitive Advantages</h4>
                      <ul className="report-list">
                        {analysis.competitiveAdvantages.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                {Array.isArray(analysis.industryTrends) &&
                  analysis.industryTrends.length > 0 && (
                    <div>
                      <h4>Industry Trends</h4>
                      <ul className="report-list">
                        {analysis.industryTrends.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                {Array.isArray(analysis.opportunities) &&
                  analysis.opportunities.length > 0 && (
                    <div>
                      <h4>Opportunities</h4>
                      <ul className="report-list">
                        {analysis.opportunities.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                {Array.isArray(analysis.challenges) &&
                  analysis.challenges.length > 0 && (
                    <div>
                      <h4>Challenges</h4>
                      <ul className="report-list">
                        {analysis.challenges.map((item, i) => (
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
                Verified market analysis is unavailable.
              </p>
            )
          )}
        </>
      )}
    </ReportSection>
  );
}
