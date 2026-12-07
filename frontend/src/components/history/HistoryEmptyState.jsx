import Button from "../Button.jsx";
import Card from "../Card.jsx";

export default function HistoryEmptyState({
  filtered = false,
  onClearFilters,
}) {
  if (filtered) {
    return (
      <Card className="history-empty-state">
        <h2>No matching reports found on this page.</h2>
        <p className="muted">
          Try adjusting your search query or status filters, or clear filters to
          view all reports on this page.
        </p>
        <div className="actions" style={{ marginTop: "16px" }}>
          <Button variant="secondary" onClick={onClearFilters}>
            Clear Filters
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <Card className="history-empty-state">
      <h2>No research reports yet</h2>
      <p className="muted">
        Start your first AI-powered company research.
      </p>
      <div className="actions" style={{ marginTop: "16px" }}>
        <Button to="/dashboard">Start New Research</Button>
      </div>
    </Card>
  );
}
