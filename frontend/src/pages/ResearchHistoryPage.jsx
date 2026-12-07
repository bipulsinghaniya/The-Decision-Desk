import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import Button from "../components/Button.jsx";
import Card from "../components/Card.jsx";
import WorkspaceSidebar from "../components/WorkspaceSidebar.jsx";
import DeleteResearchModal from "../components/history/DeleteResearchModal.jsx";
import HistoryEmptyState from "../components/history/HistoryEmptyState.jsx";
import HistoryFilters from "../components/history/HistoryFilters.jsx";
import HistoryPagination from "../components/history/HistoryPagination.jsx";
import HistoryStats from "../components/history/HistoryStats.jsx";
import ResearchHistoryCard from "../components/history/ResearchHistoryCard.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useResearchHistory } from "../hooks/useResearchHistory.js";
import { deleteResearch } from "../services/researchService.js";
import {
  filterHistoryReports,
  getNextPageAfterDelete,
} from "../utils/historyUtils.js";

export default function ResearchHistoryPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [signingOut, setSigningOut] = useState(false);
  const [search, setSearch] = useState("");
  const [executionStatus, setExecutionStatus] = useState("ALL");
  const [researchStatus, setResearchStatus] = useState("ALL");

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [feedback, setFeedback] = useState("");
  const deleteTriggerRef = useRef(null);

  const {
    reports,
    loading,
    refreshing,
    error,
    page,
    limit,
    total,
    totalPages,
    hasRunning,
    refresh,
    setPage,
  } = useResearchHistory();

  const initial = user?.name?.trim()?.charAt(0)?.toUpperCase() || "U";

  async function handleLogout() {
    setSigningOut(true);
    await logout();
    navigate("/login", { replace: true });
  }

  function handleOpenReport(researchId) {
    if (!researchId) return;
    navigate(`/research/${researchId}`);
  }

  function handleRequestDelete(report, triggerEl) {
    if (!report || report.executionStatus === "RUNNING") return;
    deleteTriggerRef.current = triggerEl || null;
    setDeleteError("");
    setDeleteTarget(report);
  }

  function handleCloseModal() {
    if (deleting) return;
    setDeleteTarget(null);
    setDeleteError("");
    const trigger = deleteTriggerRef.current;
    deleteTriggerRef.current = null;
    if (trigger && typeof trigger.focus === "function") {
      setTimeout(() => trigger.focus(), 0);
    }
  }

  async function handleConfirmDelete(id) {
    if (!id || deleting) return;

    try {
      setDeleting(true);
      setDeleteError("");

      await deleteResearch(id);

      const deletedCompany = deleteTarget?.company || "Research";
      const remainingOnPage = reports.filter((r) => r.id !== id).length;
      const nextPage = getNextPageAfterDelete(page, remainingOnPage);

      setDeleteTarget(null);
      const trigger = deleteTriggerRef.current;
      deleteTriggerRef.current = null;
      if (trigger && typeof trigger.focus === "function") {
        setTimeout(() => trigger.focus(), 0);
      }

      setFeedback(`${deletedCompany} research report deleted.`);

      if (nextPage !== page) {
        setPage(nextPage);
      } else {
        await refresh();
      }
    } catch (err) {
      const status = err?.response?.status;
      if (!err?.response) {
        setDeleteError("Unable to connect to server.");
      } else if (status === 401) {
        setDeleteError("Session expired. Please sign in again.");
      } else if (status === 404) {
        setDeleteError("Report unavailable or already deleted.");
      } else if (status === 409) {
        setDeleteError("Running research cannot be deleted.");
      } else {
        setDeleteError("Unable to delete report.");
      }
    } finally {
      setDeleting(false);
    }
  }

  const hasActiveFilters =
    Boolean(search.trim()) ||
    executionStatus !== "ALL" ||
    researchStatus !== "ALL";

  function handleClearFilters() {
    setSearch("");
    setExecutionStatus("ALL");
    setResearchStatus("ALL");
  }

  const visibleReports = filterHistoryReports(reports, {
    search,
    executionStatus,
    researchStatus,
  });

  return (
    <section className="workspace">
      <WorkspaceSidebar onLogout={handleLogout} signingOut={signingOut} />

      <div className="history-page">
        <div className="section-head" style={{ marginTop: 0 }}>
          <div>
            <p className="eyebrow">WORKSPACE / HISTORY</p>
            <h1>Research History</h1>
            <p className="muted" style={{ marginTop: "6px" }}>
              Access, track, and manage your previous AI-powered company
              research.
            </p>
          </div>

          <div className="actions">
            <span className="pill">{user?.email}</span>
            <span className="avatar" aria-label={user?.name || "Signed-in user"}>
              {initial}
            </span>
          </div>
        </div>

        <div className="history-toolbar">
          <div className="actions">
            <Button to="/dashboard">New Research</Button>
            <Button
              variant="secondary"
              onClick={refresh}
              disabled={loading || refreshing}
            >
              {refreshing ? "Refreshing..." : "Refresh"}
            </Button>
          </div>

          {hasRunning && (
            <small className="history-auto-refresh-note">
              Auto-refreshing every 10s while research is running
            </small>
          )}
        </div>

        {feedback && (
          <p role="status" className="feedback success">
            {feedback}
          </p>
        )}

        <HistoryStats reports={reports} total={total} />

        {!loading && !error && reports.length > 0 && (
          <HistoryFilters
            search={search}
            executionStatus={executionStatus}
            researchStatus={researchStatus}
            onSearchChange={setSearch}
            onExecutionStatusChange={setExecutionStatus}
            onResearchStatusChange={setResearchStatus}
            onClear={handleClearFilters}
            hasActiveFilters={hasActiveFilters}
          />
        )}

        {loading && (
          <div
            className="history-grid"
            aria-busy="true"
            aria-label="Loading research history"
          >
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="history-card history-skeleton" />
            ))}
          </div>
        )}

        {!loading && error && (
          <Card className="history-error-state">
            <h2>Unable to load research history.</h2>
            <p role="alert" className="feedback error">
              {error}
            </p>
            <div className="actions" style={{ marginTop: "16px" }}>
              <Button onClick={refresh}>Try Again</Button>
            </div>
          </Card>
        )}

        {!loading && !error && reports.length === 0 && (
          <HistoryEmptyState filtered={false} />
        )}

        {!loading && !error && reports.length > 0 && visibleReports.length === 0 && (
          <HistoryEmptyState
            filtered={true}
            onClearFilters={handleClearFilters}
          />
        )}

        {!loading && !error && visibleReports.length > 0 && (
          <div className="history-grid">
            {visibleReports.map((report) => (
              <ResearchHistoryCard
                key={report.id}
                report={report}
                onOpen={handleOpenReport}
                onRequestDelete={handleRequestDelete}
              />
            ))}
          </div>
        )}

        {!loading && !error && (
          <HistoryPagination
            page={page}
            limit={limit}
            total={total}
            totalPages={totalPages}
            onPageChange={setPage}
            disabled={refreshing}
          />
        )}

        <DeleteResearchModal
          report={deleteTarget}
          deleting={deleting}
          error={deleteError}
          onCancel={handleCloseModal}
          onConfirm={handleConfirmDelete}
        />
      </div>
    </section>
  );
}
