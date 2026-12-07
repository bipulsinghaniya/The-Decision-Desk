export default function HistoryPagination({
  page = 1,
  limit = 10,
  total = 0,
  totalPages = 0,
  onPageChange,
  disabled = false,
}) {
  if (total <= 0 || totalPages <= 0) {
    return null;
  }

  const start = (page - 1) * limit + 1;
  const end = Math.min(page * limit, total);

  const pages = [];
  for (let i = 1; i <= totalPages; i += 1) {
    pages.push(i);
  }

  return (
    <nav className="history-pagination" aria-label="Research history pagination">
      <p className="history-pagination-summary">
        Showing {start}–{end} of {total} reports
      </p>

      <div className="history-pagination-controls">
        <button
          type="button"
          className="button secondary small"
          disabled={disabled || page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          Previous
        </button>

        <div className="history-page-numbers">
          {pages.map((num) => (
            <button
              key={num}
              type="button"
              className={`button small ${num === page ? "" : "secondary"}`}
              aria-current={num === page ? "page" : undefined}
              disabled={disabled || num === page}
              onClick={() => onPageChange(num)}
            >
              {num}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="button secondary small"
          disabled={disabled || page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
        </button>
      </div>
    </nav>
  );
}
