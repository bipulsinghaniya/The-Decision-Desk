const STAMP_STYLES = {
  INVEST: {
    tone: "invest",
    title: "INVEST",
    subtitle: "Committee Verdict",
  },
  HOLD: {
    tone: "hold",
    title: "HOLD",
    subtitle: "Watchlist",
  },
  AVOID: {
    tone: "avoid",
    title: "AVOID",
    subtitle: "Committee Verdict",
  },
  "INSUFFICIENT DATA": {
    tone: "withheld",
    title: "WITHHELD",
    subtitle: "Insufficient Data",
  },
};

export default function VerdictStamp({ verdict, size = "default" }) {
  const normalized = String(verdict || "INSUFFICIENT DATA").trim().toUpperCase();
  const config = STAMP_STYLES[normalized] || STAMP_STYLES["INSUFFICIENT DATA"];
  const sizeClass = size === "large" ? "verdict-stamp-large" : "";

  return (
    <div
      className={`verdict-stamp verdict-stamp-${config.tone} ${sizeClass}`.trim()}
      aria-label={`Investment verdict: ${normalized}`}
    >
      <span className="verdict-stamp-title">{config.title}</span>
      <span className="verdict-stamp-sub">{config.subtitle}</span>
    </div>
  );
}
