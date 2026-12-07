import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import AgentArchitecture from "../components/dashboard/AgentArchitecture";
import CompanyCard from "../components/dashboard/CompanyCard";
import CompanySearchBar from "../components/dashboard/CompanySearchBar";
import ResearchHero from "../components/dashboard/ResearchHero";
import { startResearch } from "../services/researchService";

const EXPLORE_COMPANIES = [
  { name: "Infosys", ticker: "INFY" },
  { name: "TCS", ticker: "TCS" },
  { name: "Microsoft", ticker: "MSFT" },
  { name: "NVIDIA", ticker: "NVDA" },
];

export default function DashboardPage() {
  const navigate = useNavigate();

  const [company, setCompany] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const submittingRef = useRef(false);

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

  function handleCompanySelect(name) {
    if (submittingRef.current || loading) {
      return;
    }
    setCompany(name);
    submitResearch(name);
  }

  return (
    <div className="dashboard-canvas">
      <ResearchHero>
        <CompanySearchBar
          value={company}
          onChange={setCompany}
          onSubmit={handleSubmit}
          loading={loading}
          error={error}
        />
      </ResearchHero>

      <section
        className="explore-companies-section"
        aria-labelledby="explore-companies-title"
      >
        <div className="explore-companies-head">
          <h2 id="explore-companies-title">Explore Companies</h2>
        </div>

        <div className="explore-companies-grid">
          {EXPLORE_COMPANIES.map((item) => (
            <CompanyCard
              key={item.name}
              name={item.name}
              ticker={item.ticker}
              disabled={loading}
              onSelect={handleCompanySelect}
            />
          ))}
        </div>
      </section>

      <AgentArchitecture />

      <div className="sample-report-cta-wrap">
        <Link to="/sample-report" className="sample-report-cta">
          <span>Explore a sample research report</span>
          <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
