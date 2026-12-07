import { Link, useLocation } from "react-router-dom";
import { APP_CONFIG } from "../config/app";
import { useAuth } from "../context/AuthContext";
import BrandLogo from "./common/BrandLogo";
import Button from "./Button";
import UserProfileDropdown from "./UserProfileDropdown";

export default function Layout({ children }) {
  const { isAuthenticated, user, logout } = useAuth();
  const location = useLocation();
  const isProtectedView =
    location.pathname.startsWith("/dashboard") ||
    location.pathname.startsWith("/history") ||
    location.pathname.startsWith("/research");

  return (
    <div className="app-shell">
      <header className="bar wrap">
        <Link className="brand" to="/">
          <BrandLogo size="sm" />
        </Link>

        {isProtectedView ? (
          isAuthenticated ? (
            <UserProfileDropdown />
          ) : null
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
      </header>

      <main className="wrap app-main">{children}</main>

      <footer className="wrap footer">
        <Link className="brand" to="/">
          <BrandLogo size="sm" />
        </Link>
        <span>{APP_CONFIG.footerNote}</span>
      </footer>
    </div>
  );
}
