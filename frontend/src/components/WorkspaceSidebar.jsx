import { useState } from "react";
import { Link, useLocation } from "react-router-dom";

export default function WorkspaceSidebar() {
  const location = useLocation();
  const path = location.pathname;
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <aside className="sidebar" aria-label="Workspace navigation">
      <div className="sidebar-mobile-bar">
        <span className="sidebar-label">WORKSPACE</span>
        <button
          type="button"
          className="sidebar-toggle"
          aria-expanded={mobileOpen}
          aria-controls="workspace-nav-links"
          onClick={() => setMobileOpen((prev) => !prev)}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            {mobileOpen ? (
              <>
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </>
            ) : (
              <>
                <line x1="4" x2="20" y1="6" y2="6" />
                <line x1="4" x2="20" y1="12" y2="12" />
                <line x1="4" x2="20" y1="18" y2="18" />
              </>
            )}
          </svg>
          <span>{mobileOpen ? "Close" : "Menu"}</span>
        </button>
      </div>

      <span className="sidebar-label sidebar-desktop-label">WORKSPACE</span>

      <nav
        id="workspace-nav-links"
        className={`sidebar-nav ${mobileOpen ? "is-open" : ""}`}
      >
        <Link
          aria-current={path === "/dashboard" ? "page" : undefined}
          to="/dashboard"
          onClick={() => setMobileOpen(false)}
        >
          <svg
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect width="7" height="9" x="3" y="3" rx="1" />
            <rect width="7" height="5" x="14" y="3" rx="1" />
            <rect width="7" height="9" x="14" y="12" rx="1" />
            <rect width="7" height="5" x="3" y="16" rx="1" />
          </svg>
          <span>Overview</span>
        </Link>

        <Link
          aria-current={path === "/history" ? "page" : undefined}
          to="/history"
          onClick={() => setMobileOpen(false)}
        >
          <svg
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
            <path d="M3 3v5h5" />
            <path d="M12 7v5l4 2" />
          </svg>
          <span>Research History</span>
        </Link>

        <Link
          aria-current={path === "/sample-report" ? "page" : undefined}
          to="/sample-report"
          onClick={() => setMobileOpen(false)}
        >
          <svg
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="16" x2="8" y1="13" y2="13" />
            <line x1="16" x2="8" y1="17" y2="17" />
          </svg>
          <span>Sample Report</span>
        </Link>
      </nav>
    </aside>
  );
}
