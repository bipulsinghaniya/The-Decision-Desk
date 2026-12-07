import { ArrowRight } from "lucide-react";

export default function CompanyCard({ name, ticker, onSelect, disabled = false }) {
  return (
    <button
      type="button"
      className="explore-company-card"
      disabled={disabled}
      onClick={() => onSelect(name)}
    >
      <span className="explore-company-badge" aria-hidden="true">
        {name.charAt(0).toUpperCase()}
      </span>
      <span className="explore-company-meta">
        <strong>{name}</strong>
        <span>{ticker}</span>
      </span>
      <ArrowRight size={17} className="explore-company-arrow" aria-hidden="true" />
    </button>
  );
}
