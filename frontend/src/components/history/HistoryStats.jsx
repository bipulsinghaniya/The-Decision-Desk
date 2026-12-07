import { computeHistoryStats } from "../../utils/historyUtils.js";

export default function HistoryStats({ reports = [], total = 0 }) {
  const stats = computeHistoryStats(reports, total);

  const cards = [
    {
      label: "Total Reports",
      value: stats.total,
      note: "All saved reports",
    },
    {
      label: "Finished",
      value: stats.finishedOnPage,
      note: "On this page",
    },
    {
      label: "Running",
      value: stats.runningOnPage,
      note: "On this page",
    },
    {
      label: "Failed",
      value: stats.failedOnPage,
      note: "On this page",
    },
  ];

  return (
    <div className="history-stats" aria-label="Research history statistics">
      {cards.map((card) => (
        <article key={card.label} className="history-stat-card">
          <p className="history-stat-label">{card.label}</p>
          <strong className="history-stat-value">{card.value}</strong>
          <small className="history-stat-note">{card.note}</small>
        </article>
      ))}
    </div>
  );
}
