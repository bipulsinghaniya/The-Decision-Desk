import { CheckCircle2, Circle } from "lucide-react";
import { evaluatePassword } from "../utils/passwordValidation.js";

export function PasswordRequirements({ password }) {
  const { checks } = evaluatePassword(password);

  return (
    <ul className="password-checklist" aria-label="Password requirements">
      {checks.map((rule) => (
        <li
          key={rule.id}
          className={`password-rule ${rule.satisfied ? "is-valid" : "is-pending"}`}
        >
          {rule.satisfied ? (
            <CheckCircle2 size={14} className="password-rule-icon" aria-hidden="true" />
          ) : (
            <Circle size={14} className="password-rule-icon" aria-hidden="true" />
          )}
          <span>{rule.label}</span>
        </li>
      ))}
    </ul>
  );
}

export function PasswordMatchStatus({ password, confirmPassword }) {
  if (!confirmPassword) {
    return null;
  }

  const matches = password === confirmPassword;

  return (
    <p
      className={`password-match-status ${matches ? "is-match" : "is-mismatch"}`}
      aria-live="polite"
    >
      {matches ? "✓ Passwords match" : "Passwords do not match"}
    </p>
  );
}
