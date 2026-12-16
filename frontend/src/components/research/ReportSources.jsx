import ReportSection from "./ReportSection.jsx";
import { safeExternalUrl } from "../../utils/safeExternalUrl.js";

function extractDomain(urlString) {
  try {
    return new URL(urlString).hostname;
  } catch {
    return "";
  }
}

export default function ReportSources({ sources = [], evidence = [] }) {
  const sourceMap = new Map();

  for (const rawUrl of sources) {
    const safeUrl = safeExternalUrl(rawUrl);
    if (!safeUrl || sourceMap.has(safeUrl)) continue;
    sourceMap.set(safeUrl, {
      url: safeUrl,
      domain: extractDomain(safeUrl),
      title: "",
    });
  }

  for (const item of evidence) {
    for (const src of item.sources || []) {
      const safeUrl = safeExternalUrl(src?.url);
      if (!safeUrl) continue;
      const existing = sourceMap.get(safeUrl);
      if (existing) {
        if (!existing.title && src.title) {
          existing.title = src.title;
        }
      } else {
        sourceMap.set(safeUrl, {
          url: safeUrl,
          domain: extractDomain(safeUrl),
          title: src.title || "",
        });
      }
    }
  }

  const dedupedSources = [...sourceMap.values()];
  const visibleSources = dedupedSources.slice(0, 4);

  return (
    <ReportSection
      id="sources"
      title="Research Sources"
      subtitle="Deduplicated external references from verified research outputs"
    >
      {visibleSources.length === 0 ? (
        <p className="report-unavailable">
          No valid external sources were recorded for this report.
        </p>
      ) : (
        <ul className="report-sources-list">
          {visibleSources.map((source) => (
            <li key={source.url} className="report-source-item">
              <div className="report-source-meta">
                <strong>{source.title || source.domain || "External source"}</strong>
                {source.domain && (
                  <small className="report-source-domain">{source.domain}</small>
                )}
              </div>
              <a
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="source-link"
              >
                Open source
              </a>
            </li>
          ))}
        </ul>
      )}
    </ReportSection>
  );
}
