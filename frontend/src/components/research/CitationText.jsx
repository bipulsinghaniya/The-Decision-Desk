export function CitationText({
  text = "",
  evidence = [],
  onSelectCitation,
}) {
  const knownIds = new Set(evidence.map((item) => item.id));
  const parts = String(text ?? "").split(/(\[[A-Z]+-CLAIM-\d+\])/g);

  return (
    <span className="citation-text">
      {parts.map((part, index) => {
        const match = part.match(/^\[([A-Z]+-CLAIM-\d+)\]$/);

        if (match && knownIds.has(match[1])) {
          const claimId = match[1];
          if (onSelectCitation) {
            return (
              <a
                key={index}
                href={`#claim-${claimId}`}
                className="citation-link"
                onClick={(event) => {
                  event.preventDefault();
                  onSelectCitation(claimId);
                }}
              >
                {part}
              </a>
            );
          }

          return (
            <span key={index} className="citation-link">
              {part}
            </span>
          );
        }

        return <span key={index}>{part}</span>;
      })}
    </span>
  );
}
