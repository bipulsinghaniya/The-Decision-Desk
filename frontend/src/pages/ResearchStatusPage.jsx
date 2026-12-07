import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useNavigationType, useParams } from "react-router-dom";
import Button from "../components/Button";
import Card from "../components/Card";
import LiveResearchProgress from "../components/LiveResearchProgress";
import WorkspaceSidebar from "../components/WorkspaceSidebar";
import ResearchReport from "../components/research/ResearchReport";
import { useAuth } from "../context/AuthContext";
import { useResearch } from "../hooks/useResearch";

export default function ResearchStatusPage() {
  const { id } = useParams();
  return <ResearchStatusSession key={id} id={id} />;
}

function ResearchStatusSession({ id }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const navigationType = useNavigationType();
  const [signingOut, setSigningOut] = useState(false);

  const progressHeadingRef = useRef(null);
  const reportAnchorRef = useRef(null);
  const hasFollowedReportRef = useRef(false);
  const hasAutoScrolledRef = useRef(false);

  const {
    research,
    loading,
    error,
    retry,
    progress,
    connectionStatus,
  } = useResearch(id);
  const initial = user?.name?.trim()?.charAt(0)?.toUpperCase() || "U";
  const fromSearch = location.state?.fromSearch === true && navigationType === "PUSH";
  const [following, setFollowing] = useState(fromSearch);
  const companyHint = fromSearch && typeof location.state?.company === "string"
    ? location.state.company
    : "";
  const isStarting = loading && companyHint && !research;
  const isRunning = research?.executionStatus === "RUNNING";
  const isFinished = research?.executionStatus === "FINISHED";

  useEffect(() => {
    const heading = progressHeadingRef.current;
    if (!fromSearch || hasAutoScrolledRef.current || !heading) {
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      hasAutoScrolledRef.current = true;
      heading.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
        block: "start",
      });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [fromSearch, isStarting, isRunning]);

  useEffect(() => {
    const reportAnchor = reportAnchorRef.current;
    if (!following || !reportAnchor || hasFollowedReportRef.current) {
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      hasFollowedReportRef.current = true;
      reportAnchor.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
        block: "start",
      });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [following, isFinished]);

  async function handleLogout() {
    setSigningOut(true);
    await logout();
    navigate("/login", { replace: true });
  }

  function renderContent() {
    if (isStarting || isRunning) {
      const company = research?.company || companyHint;

      return (
        <>
          <header
            ref={progressHeadingRef}
            className="research-session-hero live-progress-anchor"
          >
            <div>
              <p className="research-session-label">Investment committee</p>
              <h1>Analyzing {company}</h1>
              <p>We’ll show each section as the research moves forward.</p>
            </div>
            <Button to="/dashboard" variant="secondary" size="small">
              Back to Search
            </Button>
          </header>

          <LiveResearchProgress
            progress={progress}
            connectionStatus={connectionStatus}
            research={research}
            following={following}
            onFollowingChange={setFollowing}
          />

          {error && (
            <div role="alert" className="feedback error">
              <p>{error}</p>
              <Button
                variant="secondary"
                size="small"
                onClick={retry}
                style={{ marginTop: "10px" }}
              >
                Reconnect
              </Button>
            </div>
          )}
        </>
      );
    }

    if (loading) {
      return (
        <Card>
          <h2>Loading Research...</h2>
          <p className="muted">Retrieving your research status.</p>
        </Card>
      );
    }

    if (!research) {
      return (
        <Card>
          <h2>Unable to Load Research</h2>
          <p role="alert" className="feedback error">
            {error}
          </p>
          <div className="actions" style={{ marginTop: "20px" }}>
            <Button onClick={retry}>Retry</Button>
            <Button to="/dashboard" variant="secondary">
              Back to Dashboard
            </Button>
          </div>
        </Card>
      );
    }

    if (research.executionStatus === "FAILED") {
      return (
        <Card>
          <p className="eyebrow">EXECUTION STATUS · FAILED</p>
          <h1>Research Failed</h1>
          <p role="alert" className="feedback error">
            {research.errorMessage || "Unable to complete research."}
          </p>
          <div className="actions" style={{ marginTop: "20px" }}>
            <Button to="/dashboard">Back to Search</Button>
            <Button to="/history" variant="secondary">
              Research History
            </Button>
          </div>
        </Card>
      );
    }

    if (research.executionStatus !== "FINISHED") {
      return (
        <Card>
          <p role="alert" className="feedback error">
            {error || "Unexpected research status."}
          </p>
          <div className="actions" style={{ marginTop: "20px" }}>
            <Button onClick={retry}>Retry</Button>
          </div>
        </Card>
      );
    }

    return (
      <div ref={reportAnchorRef} className="live-progress-anchor">
        <ResearchReport research={research} />
      </div>
    );
  }

  return (
    <section className="workspace">
      <WorkspaceSidebar onLogout={handleLogout} signingOut={signingOut} />

      <div>
        <div className="section-head no-print">
          <div>
            <p className="eyebrow">WORKSPACE / RESEARCH</p>
          </div>
          <div className="actions">
            <span className="pill">{user?.email}</span>
            <span className="avatar" aria-label={user?.name || "Signed-in user"}>
              {initial}
            </span>
          </div>
        </div>

        {renderContent()}
      </div>
    </section>
  );
}
