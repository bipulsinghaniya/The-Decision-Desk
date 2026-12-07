import ReportSection from "./ReportSection.jsx";

const LABELS = {
  financial: "Financial Agent",
  market: "Market Agent",
  news: "News Agent",
  risk: "Risk Agent",
};

const STATE_DISPLAY = {
  VERIFIED: { label: "VERIFIED", badgeClass: "badge-passed" },
  PARTIALLY_USABLE: { label: "PARTIALLY USABLE", badgeClass: "badge-warning" },
  REJECTED: { label: "REJECTED", badgeClass: "badge-rejected" },
};

export default function AgentVerification({ agents = [] }) {
  return (
    <ReportSection
      id="verification"
      title="Agent Verification"
      subtitle="Evidence support and verification outcomes"
    >
      <div className="report-agent-grid">
        {agents.map((agent) => {
          const stateKey =
            agent.verificationState ||
            (agent.verified ? "VERIFIED" : "REJECTED");
          const display = STATE_DISPLAY[stateKey] || STATE_DISPLAY.REJECTED;

          return (
            <article
              key={agent.agent}
              className={`report-agent-card ${
                agent.verified ? "verified" : "unverified"
              }`}
            >
              <div className="report-agent-card-header">
                <h3>{LABELS[agent.agent] || agent.agent}</h3>
                <span className={`verification-badge ${display.badgeClass}`}>
                  {display.label}
                </span>
              </div>

              {agent.evidenceScore !== null ? (
                <div className="evidence-score-block">
                  <strong className="evidence-score-value">
                    {agent.evidenceScore}%
                  </strong>
                  <div
                    className="evidence-score-track"
                    role="meter"
                    aria-label={`${LABELS[agent.agent] || agent.agent} evidence score`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={agent.evidenceScore}
                  >
                    <div
                      className={agent.verified ? "score-passed" : "score-rejected"}
                      style={{ width: `${agent.evidenceScore}%` }}
                    />
                  </div>
                </div>
              ) : (
                <p className="report-unavailable">Evidence score unavailable</p>
              )}

              <div className="report-agent-meta">
                <small>
                  Attempts:{" "}
                  {agent.attempts !== null ? agent.attempts : "Unavailable"}
                </small>
                <small>
                  Usable claims: {agent.supportedClaims?.length ?? 0}
                </small>
              </div>
            </article>
          );
        })}
      </div>

      <p className="report-note">
        Evidence scores measure claim support under the current verification
        process. Partially usable agents contribute only individually validated
        claims. Neither is an investment confidence score.
      </p>
    </ReportSection>
  );
}
