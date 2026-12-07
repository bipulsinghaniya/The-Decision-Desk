import { useEffect, useRef } from "react";

export default function DeleteResearchModal({
  report,
  deleting = false,
  error = "",
  onCancel,
  onConfirm,
}) {
  const cancelButtonRef = useRef(null);

  useEffect(() => {
    if (!report) return undefined;

    cancelButtonRef.current?.focus();

    function handleKeyDown(event) {
      if (event.key === "Escape" && !deleting) {
        event.preventDefault();
        onCancel();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [report, deleting, onCancel]);

  if (!report) {
    return null;
  }

  return (
    <div
      className="history-modal-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget && !deleting) {
          onCancel();
        }
      }}
    >
      <div
        className="history-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-modal-title"
        aria-describedby="delete-modal-desc"
      >
        <h2 id="delete-modal-title">Delete Research Report?</h2>
        <p id="delete-modal-desc">
          Are you sure you want to delete your <strong>{report.company}</strong>{" "}
          research report? This action cannot be undone.
        </p>

        {error && (
          <p role="alert" className="feedback error">
            {error}
          </p>
        )}

        <div className="history-modal-actions">
          <button
            ref={cancelButtonRef}
            type="button"
            className="button secondary small"
            onClick={onCancel}
            disabled={deleting}
          >
            Cancel
          </button>

          <button
            type="button"
            className="button small history-confirm-delete"
            onClick={() => onConfirm(report.id)}
            disabled={deleting}
          >
            {deleting ? "Deleting..." : "Delete Report"}
          </button>
        </div>
      </div>
    </div>
  );
}
