export const LIVE_STAGES = [
  {
    id: "collecting_sources",
    label: "Collecting sources",
    description:
      "Finding the official company website and gathering annual report and web sources.",
  },
  {
    id: "analyzing_company",
    label: "Analyzing the company",
    description:
      "Reviewing financial, market, news, and risk information.",
  },
  {
    id: "checking_evidence",
    label: "Checking evidence",
    description:
      "Verifying claims against retrieved source excerpts.",
    retryDescription: "Checking additional evidence.",
  },
  {
    id: "preparing_report",
    label: "Preparing your report",
    description:
      "Synthesizing verified findings and saving your research report.",
  },
];

export function deriveLiveStages(progress, research = null) {
  const agents = Object.values(progress?.agents || {});
  const hasRetried = agents.some(
    (a) => a.status === "RETRYING" || (a.attempt && a.attempt > 1)
  );

  const hasVerificationStage =
    progress?.verificationStarted === true ||
    hasRetried ||
    agents.some((a) =>
      ["VERIFYING", "VERIFIED", "REJECTED", "RETRYING"].includes(a.status)
    );

  const hasAnalysisStage =
    agents.some((a) =>
      ["RESEARCHING", "ANALYSIS_READY", "FAILED"].includes(a.status)
    ) ||
    progress?.documentStatus === "COMPLETED" ||
    progress?.documentStatus === "UNAVAILABLE";

  const hasReportStage =
    progress?.reportStatus === "SAVING" ||
    progress?.reportStatus === "COMPLETED" ||
    ["RUNNING", "COMPLETED", "FALLBACK_REPORT", "FAILED"].includes(
      progress?.committeeStatus
    );

  const hasEvents =
    (progress?.activity?.length || 0) > 0 ||
    hasReportStage ||
    hasVerificationStage ||
    hasAnalysisStage ||
    progress?.documentStatus === "PREPARING" ||
    Boolean(progress?.officialDomain);

  let activeIndex = 0;
  if (hasReportStage) {
    activeIndex = 3;
  } else if (hasVerificationStage) {
    activeIndex = 2;
  } else if (hasAnalysisStage) {
    activeIndex = 1;
  } else {
    activeIndex = 0;
  }

  const allCompleted = progress?.executionStatus === "FINISHED";
  const pollingFallbackOnly =
    !hasEvents && research?.executionStatus === "RUNNING";

  const resolvedDomain = progress?.officialDomain || research?.officialDomain;
  const analysisCount = agents.filter((agent) => agent.analysisReady).length;
  const verifiedCount = agents.filter((agent) => agent.status === "VERIFIED").length;
  const sourceDetails = [
    resolvedDomain ? `Official website: ${resolvedDomain}` : null,
    progress?.documentStatus === "COMPLETED"
      ? progress.sample ? "Annual report sample loaded" : "Annual report loaded"
      : progress?.documentStatus === "UNAVAILABLE"
        ? "Annual report unavailable. Research can use other sources."
        : null,
  ].filter(Boolean);
  const stageDetails = {
    collecting_sources: sourceDetails,
    analyzing_company: analysisCount
      ? [`Analysis received for ${analysisCount} of ${agents.length} research areas`]
      : [],
    checking_evidence: verifiedCount
      ? [`${verifiedCount} of ${agents.length} research areas verified`]
      : [],
    preparing_report: progress?.committeeStatus === "FALLBACK_REPORT"
      ? ["Preparing a limited report from the available evidence"]
      : [],
  };

  const stages = LIVE_STAGES.map((stage, index) => {
    let status = "upcoming";
    if (allCompleted || index < activeIndex) {
      status = "completed";
    } else if (index === activeIndex) {
      status = "active";
    }

    let description = stage.description;
    if (index === 2 && hasRetried && status === "active") {
      description = stage.retryDescription;
    }
    if (pollingFallbackOnly && status === "active") {
      description = "Research is in progress.";
    }

    return {
      ...stage,
      status,
      description,
      details: status === "upcoming" ? [] : stageDetails[stage.id] || [],
    };
  });

  return {
    stages,
    activeIndex,
    hasRetried,
    hasEvents,
    pollingFallbackOnly,
  };
}
