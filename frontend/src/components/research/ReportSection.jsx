export default function ReportSection({ id, title, subtitle, children }) {
  return (
    <section
      id={id}
      className="report-section"
      aria-labelledby={`${id}-title`}
    >
      <header className="report-section-header">
        <h2 id={`${id}-title`}>{title}</h2>
        {subtitle && <p className="report-section-subtitle">{subtitle}</p>}
      </header>
      <div className="report-section-content">{children}</div>
    </section>
  );
}
