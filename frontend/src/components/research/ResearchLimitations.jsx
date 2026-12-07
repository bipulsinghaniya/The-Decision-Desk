import ReportSection from "./ReportSection.jsx";

const EDUCATIONAL_DISCLAIMER =
  "Educational investment research only. This report does not constitute personalized financial, tax, or investment advice.";

export default function ResearchLimitations({ limitations = [] }) {
  const items = [
    ...new Set(
      [...limitations, EDUCATIONAL_DISCLAIMER].filter(
        (item) => typeof item === "string" && item.trim()
      )
    ),
  ];

  return (
    <ReportSection
      id="limitations"
      title="Research Limitations &amp; Disclaimer"
      subtitle="Known coverage gaps, verification exclusions, and usage notice"
    >
      <ul className="report-list report-limitations-list">
        {items.map((item, index) => (
          <li key={index}>{item}</li>
        ))}
      </ul>
    </ReportSection>
  );
}
