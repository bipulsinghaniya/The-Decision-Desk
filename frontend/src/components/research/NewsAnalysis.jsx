import ReportSection from "./ReportSection.jsx";
import { CitationText } from "./CitationText.jsx";
import { safeExternalUrl } from "../../utils/safeExternalUrl.js";

const SENTIMENT_CLASS = {
  POSITIVE: "badge-passed",
  NEGATIVE: "badge-rejected",
  NEUTRAL: "badge-neutral",
};

export default function NewsAnalysis({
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
      id="news"
      title="News Analysis"
      subtitle="Recent developments, sentiment, and supported news claims"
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
          Verified news analysis is unavailable.
        </p>
      ) : (
        <>
          {supportedClaims.length > 0 && (
            <div className="report-subsection">
              <h3>Supported News Claims</h3>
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
                Agent-generated news analysis (may contain unverified details)
              </summary>
              <p className="report-note">
                This section shows the underlying News Agent output. Only claims
                listed in Supported Claims and Evidence Explorer passed
                claim-level verification.
              </p>

              {Array.isArray(analysis.news) && analysis.news.length > 0 && (
                <div className="news-list">
                  {analysis.news.map((item, i) => {
                    const sourceUrl = safeExternalUrl(item.source);
                    const sentiment = item.sentiment || "NEUTRAL";
                    return (
                      <article key={i} className="analysis-detail-card">
                        <div className="news-item-header">
                          <h4>{item.headline}</h4>
                          <span
                            className={`verification-badge ${
                              SENTIMENT_CLASS[sentiment] || "badge-neutral"
                            }`}
                          >
                            {sentiment}
                          </span>
                        </div>
                        <p className="news-meta">
                          Date: {item.date || "Unknown"}
                        </p>
                        {item.impact && <p>{item.impact}</p>}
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
                          item.source && (
                            <p className="report-note">Source: {item.source}</p>
                          )
                        )}
                      </article>
                    );
                  })}
                </div>
              )}

              <div className="analysis-lists-grid">
                {Array.isArray(analysis.positiveDevelopments) &&
                  analysis.positiveDevelopments.length > 0 && (
                    <div>
                      <h4>Positive Developments</h4>
                      <ul className="report-list">
                        {analysis.positiveDevelopments.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                {Array.isArray(analysis.negativeDevelopments) &&
                  analysis.negativeDevelopments.length > 0 && (
                    <div>
                      <h4>Negative Developments</h4>
                      <ul className="report-list">
                        {analysis.negativeDevelopments.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                {Array.isArray(analysis.upcomingEvents) &&
                  analysis.upcomingEvents.length > 0 && (
                    <div>
                      <h4>Upcoming Events</h4>
                      <ul className="report-list">
                        {analysis.upcomingEvents.map((item, i) => (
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
                Verified news analysis is unavailable.
              </p>
            )
          )}
        </>
      )}
    </ReportSection>
  );
}
