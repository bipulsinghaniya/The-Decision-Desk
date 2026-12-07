export default function HistoryFilters({
  search = "",
  executionStatus = "ALL",
  researchStatus = "ALL",
  onSearchChange,
  onExecutionStatusChange,
  onResearchStatusChange,
  onClear,
  hasActiveFilters = false,
}) {
  return (
    <section className="history-filters" aria-label="Filter current page">
      <div className="history-filters-row">
        <label className="history-filter-field history-search-field">
          <span>Company Search</span>
          <input
            type="search"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search by company name..."
            aria-label="Search by company name"
          />
        </label>

        <label className="history-filter-field">
          <span>Execution Status</span>
          <select
            value={executionStatus}
            onChange={(e) => onExecutionStatusChange(e.target.value)}
            aria-label="Filter by execution status"
          >
            <option value="ALL">All</option>
            <option value="RUNNING">Running</option>
            <option value="FINISHED">Finished</option>
            <option value="FAILED">Failed</option>
          </select>
        </label>

        <label className="history-filter-field">
          <span>Research Status</span>
          <select
            value={researchStatus}
            onChange={(e) => onResearchStatusChange(e.target.value)}
            aria-label="Filter by research status"
          >
            <option value="ALL">All</option>
            <option value="PENDING">Pending</option>
            <option value="COMPLETED">Completed</option>
            <option value="PARTIAL">Partial</option>
            <option value="FAILED">Failed</option>
          </select>
        </label>

        {hasActiveFilters && (
          <button
            type="button"
            className="button secondary small history-clear-filters"
            onClick={onClear}
          >
            Clear Filters
          </button>
        )}
      </div>

      <small className="history-filter-note">
        Search and filters apply to the current page.
      </small>
    </section>
  );
}
