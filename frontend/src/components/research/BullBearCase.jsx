import ReportSection from "./ReportSection.jsx";
import { CitationText } from "./CitationText.jsx";

export default function BullBearCase({
  bullCase = [],
  bearCase = [],
  evidence = [],
  onSelectCitation,
}) {
  return (
    <ReportSection
      id="investment-thesis"
      title="Investment Thesis"
      subtitle="Committee bull and bear arguments grounded in verified evidence"
    >
      <div className="bull-bear-grid">
        <article className="bull-case">
          <h3>Bull Case</h3>
          {bullCase.length > 0 ? (
            <ul className="report-list">
              {bullCase.map((item, index) => (
                <li key={index}>
                  <CitationText
                    text={item}
                    evidence={evidence}
                    onSelectCitation={onSelectCitation}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <p className="report-unavailable">
              Insufficient verified evidence for a bull case.
            </p>
          )}
        </article>

        <article className="bear-case">
          <h3>Bear Case</h3>
          {bearCase.length > 0 ? (
            <ul className="report-list">
              {bearCase.map((item, index) => (
                <li key={index}>
                  <CitationText
                    text={item}
                    evidence={evidence}
                    onSelectCitation={onSelectCitation}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <p className="report-unavailable">
              Insufficient verified evidence for a bear case.
            </p>
          )}
        </article>
      </div>
    </ReportSection>
  );
}
