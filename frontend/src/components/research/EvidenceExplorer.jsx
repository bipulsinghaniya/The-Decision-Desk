import { useState } from "react";
import ReportSection from "./ReportSection.jsx";
import { safeExternalUrl } from "../../utils/safeExternalUrl.js";

const PAGE_SIZE = 8;

const AGENT_LABELS = {
  financial: "Financial",
  market: "Market",
  news: "News",
  risk: "Risk",
};

export default function EvidenceExplorer({
  evidence = [],
  filter: controlledFilter,
  onFilterChange,
  showAll: controlledShowAll,
  onShowAllChange,
  highlightedClaimId = null,
}) {
  const [internalFilter, setInternalFilter] = useState("all");
  const [internalShowAll, setInternalShowAll] = useState(false);

  const filter = controlledFilter !== undefined ? controlledFilter : internalFilter;
  const setFilter = onFilterChange || setInternalFilter;

  const showAll =
    controlledShowAll !== undefined ? controlledShowAll : internalShowAll;
  const setShowAll = onShowAllChange || setInternalShowAll;

  const filtered = evidence.filter(
    (item) => filter === "all" || item.agent === filter
  );

  const hasMore = !showAll && filtered.length > PAGE_SIZE;

  return (
    <ReportSection
      id="evidence"
      title="Evidence Explorer"
      subtitle="Supported claims and source excerpts retained by evidence verification"
    >
      <div className="evidence-controls no-print">
        <label className="evidence-filter-label">
          <span>Filter by agent</span>
          <select
            value={filter}
            onChange={(event) => {
              setFilter(event.target.value);
              setShowAll(false);
            }}
          >
            <option value="all">All agents</option>
            <option value="financial">Financial</option>
            <option value="market">Market</option>
            <option value="news">News</option>
            <option value="risk">Risk</option>
          </select>
        </label>

        <small className="evidence-count">
          Showing {hasMore ? PAGE_SIZE : filtered.length} of {filtered.length}{" "}
          supported claims
        </small>
      </div>

      {filtered.length === 0 && (
        <p className="report-unavailable">
          No supported claims available for this selection.
        </p>
      )}

      {filtered.map((item, idx) => {
        const hiddenOnScreen = !showAll && idx >= PAGE_SIZE;
        const isHighlighted = highlightedClaimId === item.id;

        return (
          <article
            key={item.id}
            id={`claim-${item.id}`}
            className={`evidence-card${
              hiddenOnScreen ? " evidence-card-paginated" : ""
            }${isHighlighted ? " evidence-card-highlighted" : ""}`}
          >
            <header className="evidence-card-header">
              <small className="evidence-claim-id">{item.id}</small>
              <span className="evidence-agent-tag">
                {AGENT_LABELS[item.agent] || item.agent}
              </span>
            </header>

            <p className="evidence-claim-text">{item.claim}</p>

            {item.evidenceQuote && <blockquote>{item.evidenceQuote}</blockquote>}

            {(item.sources || []).map((source, index) => {
              const url = safeExternalUrl(source.url);

              return (
                <div key={source.id || index} className="evidence-source">
                  <strong>{source.title || "Original source"}</strong>

                  {source.pageNumber != null && (
                    <small>Page: {source.pageNumber}</small>
                  )}

                  {source.reportYear && (
                    <small>Report year: {source.reportYear}</small>
                  )}

                  {url && (
                    <a
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="source-link"
                    >
                      Open source
                    </a>
                  )}
                </div>
              );
            })}
          </article>
        );
      })}

      {hasMore && (
        <div className="evidence-pagination no-print">
          <button
            type="button"
            className="button secondary small"
            onClick={() => setShowAll(true)}
          >
            Show all {filtered.length} claims
          </button>
        </div>
      )}

      <p className="report-note">
        Evidence excerpts reflect text retrieved during research and are not
        independently authenticated primary audits.
      </p>
    </ReportSection>
  );
}
