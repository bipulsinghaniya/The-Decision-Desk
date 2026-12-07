import { useState } from "react";
import { Link } from "react-router-dom";
import Button from "../components/Button";
import Card from "../components/Card";

export default function SampleReportPage() {
  const [partial, setPartial] = useState(false);

  return (
    <section className="narrow">
      <Link className="quiet" to="/">
        ← Back to home
      </Link>

      <div className="section-head">
        <div>
          <p className="eyebrow">SAMPLE RESEARCH REPORT · STATIC ILLUSTRATION</p>
          <h1>NVIDIA Corporation</h1>
          <p>NASDAQ · NVDA · Semiconductors · Sample data (not a live report)</p>
        </div>
        <Button
          variant="secondary"
          size="small"
          aria-pressed={partial}
          onClick={() => setPartial((prev) => !prev)}
        >
          {partial ? "Show complete report" : "Show partial report"}
        </Button>
      </div>

      <div className={`hero verdict${partial ? " partial" : ""}`}>
        <div>
          <span className="eyebrow">
            {partial ? "RESEARCH STATUS" : "AI COMMITTEE SIGNAL"}
          </span>
          <strong className="stamp">{partial ? "INSUFFICIENT DATA" : "INVEST"}</strong>
          <span className="muted">
            {partial ? "Research ended after 3 rounds" : "Illustrative committee output"}
          </span>
        </div>

        {!partial && (
          <div className="evidence">
            <b>
              85<span>/100</span>
            </b>
            <small>Evidence score</small>
          </div>
        )}
      </div>

      <Card className="summary">
        <h2>Executive summary</h2>
        <p>
          {partial
            ? "Available: company overview and recent revenue. Missing: verified profitability and documented risk factors. The report contains the information available at the end of research."
            : "This fictional example illustrates how a report summarizes growth drivers, business risks and evidence. The score describes evidence coverage and quality in the example."}
        </p>
      </Card>

      {!partial && (
        <>
          <div className="tiles two">
            <Card className="bull">
              <h3>Bull case</h3>
              <ul>
                <li>AI infrastructure demand</li>
                <li>Established developer ecosystem</li>
              </ul>
            </Card>
            <Card className="bear">
              <h3>Bear case</h3>
              <ul>
                <li>Competition</li>
                <li>Valuation sensitivity</li>
              </ul>
            </Card>
          </div>

          <div className="details">
            <details className="card">
              <summary>Company overview</summary>
              <p>Business model, segments and market position.</p>
            </details>
            <details className="card">
              <summary>Financial analysis</summary>
              <p>Periods, units and supporting sources accompany verified metrics.</p>
            </details>
            <details className="card">
              <summary>Research sources</summary>
              <p>
                Source titles, publication dates and links appear with supporting claims in a
                generated report.
              </p>
            </details>
            <details className="card">
              <summary>Execution trace</summary>
              <p>Sample run used two research rounds before the evidence check passed.</p>
            </details>
          </div>
        </>
      )}
    </section>
  );
}
