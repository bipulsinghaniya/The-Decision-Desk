import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Menu, X } from "lucide-react";
import { APP_CONFIG } from "../config/app";
import { useAuth } from "../context/AuthContext";
import { DDSealSvg } from "./common/BrandLogo";
import Button from "./Button";
import UserProfileDropdown from "./UserProfileDropdown";

export default function TopNavbar() {
  const { isAuthenticated, user, logout } = useAuth();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const path = location.pathname;
  const isProtectedView =
    path.startsWith("/dashboard") ||
    path.startsWith("/history") ||
    path.startsWith("/research");

  const showWorkspaceNav = isAuthenticated && (isProtectedView || path === "/sample-report");

  return (
    <header className="top-navbar">
      <div className="wrap top-navbar-inner">
        <Link
          className="brand top-navbar-brand"
          to={isAuthenticated ? "/dashboard" : "/"}
          onClick={() => setMobileMenuOpen(false)}
        >
          <DDSealSvg size={36} className="brand-seal" decorative />
          <span className="brand-wordmark">
            <span className="brand-name">{APP_CONFIG.productName}</span>
            <span className="top-navbar-subtitle">INTELLIGENCE PLATFORM</span>
          </span>
        </Link>

        {showWorkspaceNav ? (
          <div className="top-navbar-right">
            <nav
              id="top-workspace-nav"
              className={`top-navbar-links ${mobileMenuOpen ? "is-open" : ""}`}
              aria-label="Primary navigation"
            >
              <Link
                to="/dashboard"
                className={
                  path === "/dashboard" || path.startsWith("/research/")
                    ? "top-nav-link is-active"
                    : "top-nav-link"
                }
                onClick={() => setMobileMenuOpen(false)}
              >
                Research
              </Link>
              <Link
                to="/history"
                className={
                  path === "/history" ? "top-nav-link is-active" : "top-nav-link"
                }
                onClick={() => setMobileMenuOpen(false)}
              >
                History
              </Link>
              <Link
                to="/sample-report"
                className={
                  path === "/sample-report"
                    ? "top-nav-link is-active"
                    : "top-nav-link"
                }
                onClick={() => setMobileMenuOpen(false)}
              >
                Sample Report
              </Link>
            </nav>

            <UserProfileDropdown />

            <button
              type="button"
              className="top-navbar-mobile-toggle"
              aria-expanded={mobileMenuOpen}
              aria-controls="top-workspace-nav"
              aria-label="Toggle navigation menu"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
            >
              {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        ) : (
          <nav className="actions" aria-label="Primary navigation">
            {isAuthenticated ? (
              <>
                <Link className="quiet" to="/dashboard">
                  {user?.name ? `${user.name} · Dashboard` : "Dashboard"}
                </Link>
                <Button variant="secondary" size="small" onClick={logout}>
                  Sign out
                </Button>
              </>
            ) : (
              <>
                <Link to="/login">Log in</Link>
                <Button to="/signup" size="small">
                  Get started
                </Button>
              </>
            )}
          </nav>
        )}
      </div>
    </header>
  );
}
