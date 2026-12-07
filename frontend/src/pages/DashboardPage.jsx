import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import Button from "../components/Button";
import Card from "../components/Card";
import Field from "../components/Field";
import WorkspaceSidebar from "../components/WorkspaceSidebar";
import {
  RESEARCH_AGENTS,
  RESEARCH_METHODOLOGY,
} from "../config/researchAgents";
import { useAuth } from "../context/AuthContext";
import { startResearch } from "../services/researchService";

const COMPANY_SHORTCUTS = ["Infosys", "TCS", "Microsoft", "NVIDIA"];

export default function DashboardPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [company, setCompany] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const submittingRef = useRef(false);

  const initial = user?.name?.trim()?.charAt(0)?.toUpperCase() || "U";

  async function handleLogout() {
    setSigningOut(true);
    await logout();
    navigate("/login", { replace: true });
  }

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
      <WorkspaceSidebar onLogout={handleLogout} signingOut={signingOut} />

      <div>
        <div className="section-head">
          <div>
            <p className="eyebrow">AI-POWERED INVESTMENT RESEARCH</p>
            <h1>
              Research Smarter. <em>Decide with Evidence.</em>
            </h1>
          </div>
          <div className="actions">
            <span className="pill">{user?.email}</span>
            <span className="avatar" aria-label={user?.name || "Signed-in user"}>
              {initial}
            </span>
          </div>
        </div>

        <Card className="research-panel">
          <p style={{ marginTop: 0 }}>
            Analyze companies using specialized AI agents and evidence-grounded
            research workflows.
          </p>

          <form className="research-form" onSubmit={handleSubmit}>
            <Field
              id="company"
              label="Company Name"
              value={company}
              onChange={(event) => setCompany(event.target.value)}
              placeholder="e.g. Infosys"
              minLength={2}
              maxLength={120}
              disabled={loading}
              required
            />

            <small className="muted">
              Official website and research sources are discovered automatically.
            </small>

            <div className="company-shortcuts" aria-label="Try a company">
              <span className="company-shortcuts-label">Try a company:</span>
              <div className="company-shortcuts-list">
                {COMPANY_SHORTCUTS.map((name) => (
                  <button
                    key={name}
                    type="button"
                    className="company-chip"
                    disabled={loading}
                    onClick={() => handleShortcutClick(name)}
                  >
                    {name}
                  </button>
                ))}
              </div>
            </div>

            {error && (
              <p role="alert" className="feedback error">
                {error}
              </p>
            )}

            <div className="actions">
              <Button type="submit" disabled={loading}>
                {loading ? "Starting Research..." : "Start AI Research ↗"}
              </Button>
              <Button to="/history" variant="secondary">
                View Research History
              </Button>
              <Button to="/sample-report" variant="secondary">
                View sample report
              </Button>
            </div>
          </form>

          <p className="disclaimer muted">
            Educational investment research only. Not personalized financial
            advice.
          </p>
        </Card>

        <div className="section-head">
          <h2>Research agents</h2>
        </div>

        <div className="tiles four">
          {RESEARCH_AGENTS.map((agent) => (
            <Card key={agent.id}>
              <span className="glyph" aria-hidden="true">
                {agent.glyph}
              </span>
              <h3>{agent.name}</h3>
              <p>{agent.description}</p>
            </Card>
          ))}
        </div>

        <div className="section-head">
          <h2>How research works</h2>
        </div>

        <div className="tiles two">
          {RESEARCH_METHODOLOGY.map((item) => (
            <Card key={item.title}>
              <h3>{item.title}</h3>
              <p>{item.description}</p>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}
