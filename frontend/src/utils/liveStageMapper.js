export const LIVE_STAGES = [
  {
    id: "company_discovery",
    label: "Company Discovery",
    description: "Resolving official company identity and domain.",
  },
  {
    id: "intelligence_gathering",
    label: "Intelligence Gathering",
    description: "Collecting annual reports, financial data, and web sources.",
  },
  {
    id: "multi_agent_analysis",
    label: "Multi-Agent Analysis",
    description: "Analyzing financial, market, news, and risk findings.",
  },
  {
    id: "evidence_verification",
    label: "Evidence Verification",
    description: "Verifying claims against retrieved source excerpts.",
    retryDescription: "Checking additional evidence.",
  },
  {
    id: "committee_evaluation",
    label: "Committee Evaluation",
    description: "Evaluating business outlook, scorecard, and valuation.",
  },
  {
    id: "final_report_generation",
    label: "Final Report Generation",
    description: "Synthesizing verified findings and saving your report.",
  },
];

export function deriveLiveStages(progress, research = null) {
  const agents = Object.values(progress?.agents || {});
  const hasRetried = agents.some(
    (a) => a.status === "RETRYING" || (a.attempt && a.attempt > 1)
  );

  const resolvedDomain = progress?.officialDomain || research?.officialDomain;

  const hasIntelligenceStage =
    Boolean(resolvedDomain) || progress?.documentStatus === "PREPARING";

  const hasAnalysisStage =
    agents.some((a) =>
      ["RESEARCHING", "ANALYSIS_READY", "FAILED"].includes(a.status)
    ) ||
    progress?.documentStatus === "COMPLETED" ||
    progress?.documentStatus === "UNAVAILABLE";

  const hasVerificationStage =
    progress?.verificationStarted === true ||
    hasRetried ||
    agents.some((a) =>
      ["VERIFYING", "VERIFIED", "REJECTED", "RETRYING"].includes(a.status)
    );

  const hasCommitteeStage = ["RUNNING", "COMPLETED", "FALLBACK_REPORT", "FAILED"].includes(
    progress?.committeeStatus
  );

  const hasFinalReportStage =
    progress?.reportStatus === "SAVING" ||
    progress?.reportStatus === "COMPLETED";

  const hasEvents =
    (progress?.activity?.length || 0) > 0 ||
    hasFinalReportStage ||
    hasCommitteeStage ||
    hasVerificationStage ||
    hasAnalysisStage ||
    hasIntelligenceStage;

  let activeIndex = 0;
  if (hasFinalReportStage) {
    activeIndex = 5;
  } else if (hasCommitteeStage) {
    activeIndex = 4;
  } else if (hasVerificationStage) {
    activeIndex = 3;
  } else if (hasAnalysisStage) {
    activeIndex = 2;
  } else if (hasIntelligenceStage) {
    activeIndex = 1;
  } else {
    activeIndex = 0;
  }

  const allCompleted =
    progress?.executionStatus === "FINISHED" ||
    research?.executionStatus === "FINISHED";
  const pollingFallbackOnly =
    !hasEvents && research?.executionStatus === "RUNNING";

  const analysisCount = agents.filter((agent) => agent.analysisReady).length;
  const verifiedCount = agents.filter((agent) => agent.status === "VERIFIED").length;

  const stageDetails = {
    company_discovery: resolvedDomain ? [`Official website: ${resolvedDomain}`] : [],
    intelligence_gathering: [
      progress?.documentStatus === "COMPLETED"
        ? progress.sample
          ? "Annual report sample loaded"
          : "Annual report loaded"
        : progress?.documentStatus === "UNAVAILABLE"
          ? "Annual report unavailable. Research can use other sources."
          : null,
    ].filter(Boolean),
    multi_agent_analysis: analysisCount
      ? [`Analysis received for ${analysisCount} of ${agents.length} research areas`]
      : [],
    evidence_verification: verifiedCount
      ? [`${verifiedCount} of ${agents.length} research areas verified`]
      : [],
    committee_evaluation:
      progress?.committeeStatus === "FALLBACK_REPORT"
        ? ["Preparing a limited report from the available evidence"]
        : [],
    final_report_generation: [],
  };

  const stages = LIVE_STAGES.map((stage, index) => {
    let status = "upcoming";
    if (allCompleted || index < activeIndex) {
      status = "completed";
    } else if (index === activeIndex) {
      status = "active";
    }

    let description = stage.description;
    if (index === 3 && hasRetried && status === "active") {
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
