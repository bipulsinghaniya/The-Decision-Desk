import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronDown, LogOut } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function UserProfileDropdown() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const containerRef = useRef(null);

  const displayName = user?.name?.trim() || "Account";
  const displayEmail = user?.email?.trim() || "";
  const initialSource = displayName !== "Account" ? displayName : displayEmail;
  const initial = initialSource ? initialSource.charAt(0).toUpperCase() : "U";

  useEffect(() => {
    if (!open) return undefined;

    function handleOutsideClick(event) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  async function handleSignOut() {
    setSigningOut(true);
    setOpen(false);
    await logout();
    navigate("/login", { replace: true });
  }

  return (
    <div className="profile-menu" ref={containerRef}>
      <button
        type="button"
        className="profile-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account menu for ${displayName}`}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className="avatar" aria-hidden="true">
          {initial}
        </span>
        <ChevronDown
          size={15}
          className={`profile-chevron ${open ? "is-open" : ""}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div className="profile-dropdown" role="menu">
          <div className="profile-dropdown-header">
            <strong className="profile-dropdown-name">{displayName}</strong>
            {displayEmail && (
              <span className="profile-dropdown-email">{displayEmail}</span>
            )}
          </div>

          <hr className="profile-dropdown-divider" />

          <button
            type="button"
            className="profile-dropdown-item profile-dropdown-signout"
            role="menuitem"
            disabled={signingOut}
            onClick={handleSignOut}
          >
            <LogOut size={16} aria-hidden="true" />
            <span>{signingOut ? "Signing out..." : "Sign Out"}</span>
          </button>
        </div>
      )}
    </div>
  );
}
