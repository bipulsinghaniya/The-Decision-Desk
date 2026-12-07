import { Link } from "react-router-dom";
import { CitationText } from "./CitationText.jsx";
import ReportSection from "./ReportSection.jsx";

export function BusinessScoreHero({ scorecard }) {
  if (!scorecard) {
    return null;
  }

  const hasScore = scorecard.score !== null;

  return (
    <aside className="report-score-hero" aria-labelledby="business-score-title">
      <h2 id="business-score-title">Business research score</h2>

      {hasScore ? (
        <>
          <p className="report-score-number">
            {scorecard.score}
            <span>/100</span>
          </p>
          <meter
            className="report-score-meter"
            min={0}
            max={100}
            value={scorecard.score}
            aria-labelledby="business-score-title"
          />
        </>
      ) : (
        <p className="report-score-unavailable">Score unavailable</p>
      )}

      <div className="report-score-meta">
        {hasScore &&
        (scorecard.status === "PARTIAL" || scorecard.status === "PROVISIONAL") ? (
          <span className="report-score-provisional">Provisional</span>
        ) : null}
        <span>{scorecard.coverage}% evidence coverage</span>
      </div>

      <div className="report-score-actions no-print">
        {scorecard.dimensions.length > 0 ? (
          <a className="report-score-jump" href="#score-breakdown">
            See score breakdown <span aria-hidden="true">↓</span>
          </a>
        ) : null}
        <Link to="/dashboard" className="button secondary small">
          New Research
        </Link>
      </div>
    </aside>
  );
}

export function BusinessScoreBreakdown({
  scorecard,
  evidence = [],
  onSelectCitation,
}) {
  if (!scorecard?.dimensions?.length) {
    return null;
  }

  return (
    <ReportSection id="score-breakdown" title="Score breakdown">
      <div className="report-score-breakdown">
        {scorecard.dimensions.map((dimension) => {
          const hasDimensionScore = dimension.score !== null;
          const contributionText =
            typeof dimension.contribution === "number"
              ? `${dimension.contribution.toFixed(1)} weighted pts`
              : null;

          return (
            <article
              key={dimension.id || dimension.key || dimension.label}
              className="report-score-dimension"
            >
              <header className="report-score-dimension-header">
                <h3>{dimension.label}</h3>
                <span className="report-score-dimension-weight">
                  {dimension.weight}% weight
                </span>
              </header>

              {hasDimensionScore ? (
                <>
                  <div className="report-score-dimension-value-row">
                    <span className="report-score-dimension-value">
                      {dimension.score}/100
                    </span>
                    {contributionText ? (
                      <span className="report-score-dimension-contribution">
                        {contributionText}
                      </span>
                    ) : null}
                  </div>
                  <meter
                    className="report-score-dimension-meter"
                    min={0}
                    max={100}
                    value={dimension.score}
                    aria-label={`${dimension.label} score`}
                  />
                </>
              ) : (
                <p className="report-score-dimension-unavailable">Unavailable</p>
              )}

              {dimension.rationale ? (
                <div className="report-score-dimension-rationale">
                  <CitationText
                    text={dimension.rationale}
                    evidence={evidence}
                    onSelectCitation={onSelectCitation}
                  />
                </div>
              ) : null}

              {dimension.claimIds?.length > 0 ? (
                <div className="report-score-dimension-claims">
                  <CitationText
                    text={dimension.claimIds.map((id) => `[${id}]`).join(" ")}
                    evidence={evidence}
                    onSelectCitation={onSelectCitation}
                  />
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
    </ReportSection>
  );
}

export default BusinessScoreBreakdown;
