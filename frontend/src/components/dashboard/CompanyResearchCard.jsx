import Button from "../Button";

export default function CompanyResearchCard({
  company,
  onCompanyChange,
  onSubmit,
  onShortcutClick,
  shortcuts = ["Infosys", "TCS", "Microsoft", "NVIDIA"],
  loading = false,
  error = "",
}) {
  return (
    <section className="dashboard-card research-launch-card" aria-labelledby="start-research-title">
      <div className="research-launch-head">
        <h2 id="start-research-title">Start New Research</h2>
        <p className="muted">
          Enter a company name to generate an evidence-grounded AI research report.
        </p>
      </div>

      <form className="research-launch-form" onSubmit={onSubmit}>
        <div className="research-input-row">
          <label htmlFor="company" className="sr-only">
            Company Name
          </label>
          <div className="research-search-field">
            <svg
              className="research-search-icon"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            <input
              id="company"
              type="text"
              value={company}
              onChange={(event) => onCompanyChange(event.target.value)}
              placeholder="Search a company, e.g. NVIDIA"
              minLength={2}
              maxLength={120}
              disabled={loading}
              required
            />
          </div>

          <Button type="submit" disabled={loading}>
            {loading ? "Starting Research..." : "Start AI Research"}
          </Button>
        </div>

        <small className="muted">
          Official website and research sources are discovered automatically.
        </small>

        <div className="company-shortcuts" aria-label="Suggested companies">
          <span className="company-shortcuts-label">Try a company:</span>
          <div className="company-shortcuts-list">
            {shortcuts.map((name) => (
              <button
                key={name}
                type="button"
                className="company-chip"
                disabled={loading}
                onClick={() => onShortcutClick(name)}
              >
                {name}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <p role="alert" className="feedback error">
            {error}
          </p>
        )}
      </form>

      <p className="disclaimer muted">
        Educational investment research only. Not personalized financial advice.
      </p>
    </section>
  );
}
