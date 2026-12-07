import { ArrowUpRight, Search } from "lucide-react";

export default function CompanySearchBar({
  value,
  onChange,
  onSubmit,
  loading = false,
  error = "",
}) {
  const isDisabled = loading || value.trim().length === 0;

  return (
    <form className="hero-search-form" onSubmit={onSubmit}>
      <label htmlFor="company" className="sr-only">
        Company Name
      </label>

      <div className="hero-search-box">
        <Search size={19} className="hero-search-icon" aria-hidden="true" />
        <input
          id="company"
          type="text"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Enter any company name..."
          minLength={2}
          maxLength={120}
          disabled={loading}
          required
        />
        <button
          type="submit"
          className="hero-search-submit"
          disabled={isDisabled}
        >
          <span>{loading ? "Analyzing..." : "Analyze Company"}</span>
          {!loading && <ArrowUpRight size={17} aria-hidden="true" />}
        </button>
      </div>

      <p className="hero-search-caption">
        Financial intelligence · Market analysis · Risk assessment
      </p>

      {error && (
        <p role="alert" className="feedback error hero-search-error">
          {error}
        </p>
      )}
    </form>
  );
}
