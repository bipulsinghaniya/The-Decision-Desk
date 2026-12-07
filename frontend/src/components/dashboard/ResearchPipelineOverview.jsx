const PIPELINE_AGENTS = [
  {
    id: "financial",
    name: "Financial Agent",
    description: "Revenue, profitability, debt, and cash flow analysis.",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <line x1="12" x2="12" y1="2" y2="22" />
        <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
      </svg>
    ),
  },
  {
    id: "market",
    name: "Market Agent",
    description: "Market position, competitors, and industry trends.",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="10" />
        <circle cx="12" cy="12" r="6" />
        <circle cx="12" cy="12" r="2" />
      </svg>
    ),
  },
  {
    id: "news",
    name: "News Agent",
    description: "Recent company developments and announcements.",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2" />
        <path d="M18 14h-8" />
        <path d="M15 18h-5" />
        <path d="M10 6h8v4h-8V6Z" />
      </svg>
    ),
  },
  {
    id: "risk",
    name: "Risk Agent",
    description: "Financial, operational, and regulatory risk review.",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
        <path d="M12 8v4" />
        <path d="M12 16h.01" />
      </svg>
    ),
  },
];

export default function ResearchPipelineOverview() {
  return (
    <section className="dashboard-card" aria-labelledby="pipeline-overview-title">
      <div className="dashboard-section-head">
        <h2 id="pipeline-overview-title">AI Research Pipeline</h2>
      </div>

      <div className="pipeline-agents-grid">
        {PIPELINE_AGENTS.map((agent) => (
          <article key={agent.id} className="pipeline-agent-card">
            <span className="pipeline-agent-icon">{agent.icon}</span>
            <h3>{agent.name}</h3>
            <p>{agent.description}</p>
          </article>
        ))}
      </div>

      <div className="pipeline-flow-bar" aria-label="Research workflow stages">
        <span>Evidence Verification</span>
        <span aria-hidden="true">→</span>
        <span>Investment Committee</span>
        <span aria-hidden="true">→</span>
        <span>Research Report</span>
      </div>
    </section>
  );
}
