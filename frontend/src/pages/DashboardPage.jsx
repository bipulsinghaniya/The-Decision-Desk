import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import WorkspaceSidebar from "../components/WorkspaceSidebar";
import CompanyResearchCard from "../components/dashboard/CompanyResearchCard";
import DashboardStats from "../components/dashboard/DashboardStats";
import RecentResearch from "../components/dashboard/RecentResearch";
import ResearchPipelineOverview from "../components/dashboard/ResearchPipelineOverview";
import {
  getResearchHistory,
  startResearch,
} from "../services/researchService";

const COMPANY_SHORTCUTS = ["Infosys", "TCS", "Microsoft", "NVIDIA"];

export default function DashboardPage() {
  const navigate = useNavigate();

  const [company, setCompany] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [historyReports, setHistoryReports] = useState([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState("");
  const submittingRef = useRef(false);

  useEffect(() => {
    const controller = new AbortController();

    async function loadHistory() {
      try {
        setHistoryLoading(true);
        setHistoryError("");
        const payload = await getResearchHistory({
          page: 1,
          limit: 20,
          signal: controller.signal,
        });
        const items = Array.isArray(payload?.data) ? payload.data : [];
        const total = Number.isSafeInteger(payload?.pagination?.total)
          ? payload.pagination.total
          : items.length;
        setHistoryReports(items);
        setHistoryTotal(total);
      } catch (err) {
        if (
          err?.name === "CanceledError" ||
          err?.name === "AbortError" ||
          err?.code === "ERR_CANCELED"
        ) {
          return;
        }
        setHistoryError("Recent research is temporarily unavailable.");
      } finally {
        if (!controller.signal.aborted) {
          setHistoryLoading(false);
        }
      }
    }

    loadHistory();
    return () => controller.abort();
  }, []);

  async function submitResearch(targetCompany) {
    if (submittingRef.current || loading) {
      return;
    }

    setError("");

    const cleanCompany = String(targetCompany || "").trim();

    if (cleanCompany.length < 2) {
      setError("Please enter a valid company name.");
      return;
    }

    submittingRef.current = true;
    try {
      setLoading(true);

      const research = await startResearch(cleanCompany);

      if (!research?.researchId) {
        throw new Error("Research ID was not returned.");
      }

      navigate(`/research/${research.researchId}`, {
        state: { fromSearch: true, company: cleanCompany },
      });
    } catch (err) {
      const status = err?.response?.status;

      if (!err?.response) {
        if (err?.code === "ECONNABORTED") {
          setError(
            "Request timed out. Please check Research History before submitting again."
          );
        } else {
          setError("Unable to connect to the research server.");
        }
      } else if (status === 409) {
        setError("You already have a research job running.");
      } else if (status === 429) {
        setError("Too many requests. Please wait a moment and try again.");
      } else if (status === 503) {
        setError("The research engine is busy. Please try again shortly.");
      } else if (status === 400) {
        setError("Please enter a valid company name.");
      } else if (status === 401) {
        setError("Your session has expired. Please sign in again.");
      } else if (status === 403) {
        setError("Access denied.");
      } else {
        setError("Unable to start research. Please try again.");
      }
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    submitResearch(company);
  }

  function handleShortcutClick(name) {
    if (submittingRef.current || loading) {
      return;
    }
    setCompany(name);
    submitResearch(name);
  }

  return (
    <section className="workspace">
      <WorkspaceSidebar />

      <div className="dashboard-main">
        <header className="dashboard-hero">
          <p className="eyebrow">AI-POWERED INVESTMENT RESEARCH</p>
          <h1>
            Research Smarter. <em>Decide with Evidence.</em>
          </h1>
          <p className="dashboard-hero-desc">
            Analyze companies using specialized AI agents, verified financial
            data, and evidence-grounded research workflows.
          </p>
        </header>

        <DashboardStats
          reports={historyReports}
          total={historyTotal}
          loading={historyLoading}
        />

        <CompanyResearchCard
          company={company}
          onCompanyChange={setCompany}
          onSubmit={handleSubmit}
          onShortcutClick={handleShortcutClick}
          shortcuts={COMPANY_SHORTCUTS}
          loading={loading}
          error={error}
        />

        <RecentResearch
          reports={historyReports}
          loading={historyLoading}
          error={historyError}
        />

        <ResearchPipelineOverview />
      </div>
    </section>
  );
}
