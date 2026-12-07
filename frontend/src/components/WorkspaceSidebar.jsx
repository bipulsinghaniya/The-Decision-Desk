import { Link, useLocation } from "react-router-dom";

export default function WorkspaceSidebar({ onLogout, signingOut = false }) {
  const location = useLocation();
  const path = location.pathname;

  return (
    <aside className="sidebar" aria-label="Workspace navigation">
      <Link
        aria-current={path === "/dashboard" ? "page" : undefined}
        to="/dashboard"
      >
        ▦ &nbsp; Overview
      </Link>
      <Link
        aria-current={path === "/history" ? "page" : undefined}
        to="/history"
      >
        ◫ &nbsp; Research History
      </Link>
      <Link
        aria-current={path === "/sample-report" ? "page" : undefined}
        to="/sample-report"
      >
        ▤ &nbsp; Sample Report
      </Link>
      <button type="button" onClick={onLogout} disabled={signingOut}>
        ↪ &nbsp; {signingOut ? "Signing out..." : "Sign Out"}
      </button>
    </aside>
  );
}
