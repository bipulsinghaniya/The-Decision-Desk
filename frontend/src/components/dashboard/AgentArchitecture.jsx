import {
  BarChart3,
  Globe,
  Newspaper,
  ShieldCheck,
  Scale,
} from "lucide-react";

const SPECIALIZED_AGENTS = [
  {
    id: "financial",
    name: "Financial Agent",
    detail: "Revenue, margins, cash flow & valuation multiples",
    Icon: BarChart3,
  },
  {
    id: "market",
    name: "Market Agent",
    detail: "Competitive moat, peers & industry dynamics",
    Icon: Globe,
  },
  {
    id: "news",
    name: "News Agent",
    detail: "Recent filings, contracts & catalysts",
    Icon: Newspaper,
  },
  {
    id: "risk",
    name: "Risk Agent",
    detail: "Operational, regulatory & downside risks",
    Icon: ShieldCheck,
  },
];

export default function AgentArchitecture() {
  return (
    <section
      className="architecture-section"
      aria-labelledby="agent-architecture-title"
    >
      <p id="agent-architecture-title" className="architecture-eyebrow">
        POWERED BY FOUR SPECIALIZED AI AGENTS
      </p>

      <div className="architecture-agents-grid">
        {SPECIALIZED_AGENTS.map((agent) => {
          const Icon = agent.Icon;
          return (
            <article key={agent.id} className="architecture-agent-card">
              <span className="architecture-agent-icon">
                <Icon size={20} aria-hidden="true" />
              </span>
              <h3>{agent.name}</h3>
              <p>{agent.detail}</p>
            </article>
          );
        })}
      </div>

      <div className="architecture-connectors" aria-hidden="true">
        <span className="connector-stem" />
        <span className="connector-bar" />
        <span className="connector-stem" />
      </div>

      <div className="architecture-committee-card">
        <span className="architecture-committee-icon">
          <Scale size={20} aria-hidden="true" />
        </span>
        <div>
          <strong>Investment Research Committee</strong>
          <p>Evidence verification &amp; research synthesis</p>
        </div>
      </div>
    </section>
  );
}
