import ReportSection from "./ReportSection.jsx";
import { formatReportDate } from "../../utils/reportFormatters.js";

function formatMoney(value, currency) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "N/A";
  }
  const abs = Math.abs(value);
  let scaled = value.toLocaleString(undefined, { maximumFractionDigits: 2 });
  if (abs >= 1e12) scaled = `${(value / 1e12).toFixed(2)}T`;
  else if (abs >= 1e9) scaled = `${(value / 1e9).toFixed(2)}B`;
  else if (abs >= 1e6) scaled = `${(value / 1e6).toFixed(2)}M`;

  return currency ? `${currency} ${scaled}` : scaled;
}

function formatRatio(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "N/A";
  }
  return value.toFixed(2);
}

function formatFractionalPercent(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "N/A";
  }
  return `${(value * 100).toFixed(2)}%`;
}

export default function FinancialSnapshot({ snapshot }) {
  if (!snapshot?.symbol) {
    return (
      <ReportSection
        id="financial-snapshot"
        title="Financial Snapshot"
        subtitle="Structured market and fundamental metrics"
      >
        <p className="report-unavailable">
          Structured Yahoo Finance market and fundamental snapshot is unavailable
          for this research run.
        </p>
      </ReportSection>
    );
  }

  const tradingCurrency = snapshot.currency || "";
  const reportingCurrency = snapshot.financialCurrency || tradingCurrency;
  const periods = snapshot.reportingPeriods || {};

  const cards = [
    {
      label: "Current stock price",
      value: formatMoney(snapshot.quote?.currentPrice, tradingCurrency),
      period: periods.currentPrice || "UNKNOWN",
    },
    {
      label: "Market capitalization",
      value: formatMoney(snapshot.quote?.marketCap, tradingCurrency),
      period: periods.marketCap || "UNKNOWN",
    },
    {
      label: "Trailing P/E",
      value: formatRatio(snapshot.valuation?.trailingPE),
      period: periods.trailingPE || "UNKNOWN",
    },
    {
      label: "Revenue",
      value: formatMoney(
        snapshot.fundamentals?.totalRevenue,
        reportingCurrency
      ),
      period: periods.totalRevenue || "UNKNOWN",
    },
    {
      label: "Revenue growth",
      value: formatFractionalPercent(snapshot.fundamentals?.revenueGrowth),
      period: periods.revenueGrowth || "UNKNOWN",
    },
    {
      label: "Profit margin",
      value: formatFractionalPercent(snapshot.fundamentals?.profitMargins),
      period: periods.profitMargins || "UNKNOWN",
    },
    {
      label: "Total debt",
      value: formatMoney(snapshot.fundamentals?.totalDebt, reportingCurrency),
      period: periods.totalDebt || "UNKNOWN",
    },
    {
      label: "Free cash flow",
      value: formatMoney(
        snapshot.fundamentals?.freeCashflow,
        reportingCurrency
      ),
      period: periods.freeCashflow || "UNKNOWN",
    },
  ];

  return (
    <ReportSection
      id="financial-snapshot"
      title="Financial Snapshot"
      subtitle={`${snapshot.symbol}${snapshot.exchange ? ` · ${snapshot.exchange}` : ""} · Source: Yahoo Finance (unverified)`}
    >
      <div className="snapshot-grid">
        {cards.map((card) => (
          <article key={card.label} className="snapshot-card">
            <p className="report-metric-label">{card.label}</p>
            <strong className="snapshot-value">{card.value}</strong>
            <small className="snapshot-period">Period: {card.period}</small>
          </article>
        ))}
      </div>

      <p className="report-note">
        Market quote as of:{" "}
        {snapshot.quote?.priceAsOf
          ? formatReportDate(snapshot.quote.priceAsOf)
          : "Unavailable"}
        {" · "}Retrieved:{" "}
        {snapshot.fetchedAt ? formatReportDate(snapshot.fetchedAt) : "Unavailable"}
      </p>
    </ReportSection>
  );
}
