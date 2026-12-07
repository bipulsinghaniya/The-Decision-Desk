import { computeDashboardStats } from "../../utils/dashboardStats.js";

export default function DashboardStats({ reports = [], total = null, loading = false }) {
  const stats = computeDashboardStats(reports, total);

  const cards = [
    {
      label: "Total Research",
      value: loading ? "…" : String(stats.totalResearch),
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
        </svg>
      ),
    },
    {
      label: "Completed Reports",
      value: loading ? "…" : String(stats.completedReports),
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
          <polyline points="22 4 12 14.01 9 11.01" />
        </svg>
      ),
    },
    {
      label: "Companies Analyzed",
      value: loading ? "…" : String(stats.companiesAnalyzed),
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 21h18" />
          <path d="M5 21V7l8-4v18" />
          <path d="M19 21V11l-6-4" />
        </svg>
      ),
    },
    {
      label: "Average Research Score",
      value: loading
        ? "…"
        : stats.averageScore !== null
          ? `${stats.averageScore}/100`
          : "—",
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <line x1="18" x2="18" y1="20" y2="10" />
          <line x1="12" x2="12" y1="20" y2="4" />
          <line x1="6" x2="6" y1="20" y2="14" />
        </svg>
      ),
    },
  ];

  return (
    <div className="dashboard-stats-grid" aria-label="Workspace statistics">
      {cards.map((card) => (
        <article key={card.label} className="dashboard-stat-card">
          <div className="dashboard-stat-top">
            <span className="dashboard-stat-label">{card.label}</span>
            <span className="dashboard-stat-icon">{card.icon}</span>
          </div>
          <strong className="dashboard-stat-value">{card.value}</strong>
        </article>
      ))}
    </div>
  );
}
