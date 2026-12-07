import { useState } from "react";
import ReportHeader from "./ReportHeader.jsx";
import { BusinessScoreBreakdown } from "./BusinessScorecard.jsx";
import ReportMetrics from "./ReportMetrics.jsx";
import FinancialSnapshot from "./FinancialSnapshot.jsx";
import ExecutiveSummary from "./ExecutiveSummary.jsx";
import AgentVerification from "./AgentVerification.jsx";
import FinancialAnalysis from "./FinancialAnalysis.jsx";
import MarketAnalysis from "./MarketAnalysis.jsx";
import NewsAnalysis from "./NewsAnalysis.jsx";
import RiskAnalysis from "./RiskAnalysis.jsx";
import BullBearCase from "./BullBearCase.jsx";
import EvidenceExplorer from "./EvidenceExplorer.jsx";
import ReportSources from "./ReportSources.jsx";
import ResearchLimitations from "./ResearchLimitations.jsx";
import { normalizeResearchReport } from "../../utils/normalizeResearchReport.js";

const NAV_LINKS = [
  { href: "#overview", label: "Overview" },
  { href: "#score-breakdown", label: "Score breakdown" },
  { href: "#financial-snapshot", label: "Snapshot" },
  { href: "#financial", label: "Financial" },
  { href: "#market", label: "Market" },
  { href: "#news", label: "News" },
  { href: "#risk", label: "Risk" },
  { href: "#investment-thesis", label: "Investment Thesis" },
  { href: "#evidence", label: "Evidence" },
  { href: "#sources", label: "Sources" },
  { href: "#limitations", label: "Limitations" },
  { href: "#verification", label: "Verification" },
];

export default function ResearchReport({ research }) {
  const [evidenceFilter, setEvidenceFilter] = useState("all");
  const [showAllEvidence, setShowAllEvidence] = useState(false);
  const [highlightedClaimId, setHighlightedClaimId] = useState(null);

  const report = normalizeResearchReport(research);

  if (!report) {
    return (
      <p className="report-unavailable">Research report unavailable.</p>
    );
  }

  const getAgent = (name) =>
    report.agents.find((agent) => agent.agent === name);

  function handleSelectCitation(claimId) {
    setEvidenceFilter("all");
    setShowAllEvidence(true);
    setHighlightedClaimId(claimId);

    if (typeof document !== "undefined") {
      setTimeout(() => {
        const target = document.getElementById(`claim-${claimId}`);
        target?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 0);
    }
  }

  const visibleNavLinks = NAV_LINKS.filter(
    (item) =>
      item.href !== "#score-breakdown" ||
      Boolean(report.businessScorecard?.dimensions?.length)
  );

  return (
    <div className="research-report">
      <ReportHeader report={report}>
        <ExecutiveSummary
          report={report}
          onSelectCitation={handleSelectCitation}
        />
      </ReportHeader>

      <nav className="report-navigation no-print" aria-label="Report sections">
        {visibleNavLinks.map((item) => (
          <a key={item.href} href={item.href} className="report-nav-link">
            {item.label}
          </a>
        ))}
      </nav>

      <BusinessScoreBreakdown
        scorecard={report.businessScorecard}
        evidence={report.evidence}
        onSelectCitation={handleSelectCitation}
      />

      <ReportMetrics report={report} />

      <FinancialSnapshot snapshot={report.financialSnapshot} />

      <FinancialAnalysis
        agent={getAgent("financial")}
        summary={report.financialSummary}
        evidence={report.evidence}
        onSelectCitation={handleSelectCitation}
      />

      <MarketAnalysis
        agent={getAgent("market")}
        summary={report.marketSummary}
        evidence={report.evidence}
        onSelectCitation={handleSelectCitation}
      />

      <NewsAnalysis
        agent={getAgent("news")}
        summary={report.newsSummary}
        evidence={report.evidence}
        onSelectCitation={handleSelectCitation}
      />

      <RiskAnalysis
        agent={getAgent("risk")}
        summary={report.riskSummary}
        evidence={report.evidence}
        onSelectCitation={handleSelectCitation}
      />

      <BullBearCase
        bullCase={report.bullCase}
        bearCase={report.bearCase}
        evidence={report.evidence}
        onSelectCitation={handleSelectCitation}
      />

      <EvidenceExplorer
        evidence={report.evidence}
        filter={evidenceFilter}
        onFilterChange={setEvidenceFilter}
        showAll={showAllEvidence}
        onShowAllChange={setShowAllEvidence}
        highlightedClaimId={highlightedClaimId}
      />

      <ReportSources sources={report.sources} evidence={report.evidence} />

      <ResearchLimitations limitations={report.limitations} />

      <AgentVerification agents={report.agents} />
    </div>
  );
}
