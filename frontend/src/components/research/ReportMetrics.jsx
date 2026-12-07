import { formatDuration } from "../../utils/reportFormatters.js";

export default function ReportMetrics({ report }) {
  const metrics = [
    {
      label: "Verified agents",
      value: `${report.verifiedAgentCount}/4`,
    },
    {
      label: "Supported claims",
      value:
        report.supportedClaimCount != null
          ? String(report.supportedClaimCount)
          : "Unavailable",
    },
    {
      label: "Research duration",
      value: formatDuration(report.durationMs),
    },
    {
      label: "Committee generation",
      value:
        report.usedLLM === true
          ? "AI synthesis"
          : report.usedLLM === false
            ? "Fallback report"
            : "Unavailable",
    },
  ];

  return (
    <div className="report-metrics" aria-label="Research summary metrics">
      {metrics.map((metric) => (
        <article key={metric.label} className="report-metric-card">
          <p className="report-metric-label">{metric.label}</p>
          <strong className="report-metric-value">{metric.value}</strong>
        </article>
      ))}
    </div>
  );
}
