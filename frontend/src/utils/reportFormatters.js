export function formatDuration(ms) {
  if (!Number.isFinite(ms) || ms < 0) {
    return "Unavailable";
  }

  const seconds = Math.round(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;

  return minutes > 0 ? `${minutes}m ${remaining}s` : `${seconds}s`;
}

export function formatReportDate(value) {
  if (!value) {
    return "Unavailable";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "Unavailable";
  }

  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function getVerdictStyle(verdict) {
  switch (verdict) {
    case "INVEST":
      return "positive";
    case "HOLD":
      return "neutral";
    case "AVOID":
      return "negative";
    case "INSUFFICIENT DATA":
      return "warning";
    default:
      return "unknown";
  }
}
