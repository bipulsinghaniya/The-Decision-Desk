import Button from "../components/Button";
import Card from "../components/Card";
import OrbitArt from "../components/OrbitArt";
import { useAuth } from "../context/AuthContext";

const STEPS = [
  {
    glyph: "⌕",
    title: "Search a company",
    description: "Enter a company name or ticker to begin.",
  },
  {
    glyph: "◎",
    title: "Review the evidence",
    description: "The workflow gathers sources and checks for gaps.",
  },
  {
    glyph: "▤",
    title: "Read the report",
    description: "Compare the bull and bear cases and open the supporting sources.",
  },
];

export default function LandingPage() {
  const { isAuthenticated } = useAuth();

  return (
    <section>
      <div className="hero split">
        <div className="hero-copy">
          <p className="eyebrow">COMPANY RESEARCH</p>
          <h1>
            Know the company.
            <br />
            <em>See the evidence.</em>
          </h1>
          <p>
            Explore a company’s financials, competitors and risks in one AI research report,
            with the sources behind the findings.
          </p>
          <div className="actions">
            <Button to={isAuthenticated ? "/dashboard" : "/signup"}>
              Start researching ↗
            </Button>
            <Button to="/sample-report" variant="secondary">
              View sample report
            </Button>
          </div>
        </div>
        <OrbitArt />
      </div>

      <div className="section-head">
        <h2>How it works</h2>
      </div>

      <div className="tiles">
        {STEPS.map((step) => (
          <Card key={step.title}>
            <span className="glyph" aria-hidden="true">
              {step.glyph}
            </span>
            <h3>{step.title}</h3>
            <p>{step.description}</p>
          </Card>
        ))}
      </div>
    </section>
  );
}
