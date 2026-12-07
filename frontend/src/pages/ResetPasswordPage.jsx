import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import AuthShell from "../components/AuthShell";
import Button from "../components/Button";
import Field from "../components/Field";
import {
  PasswordMatchStatus,
  PasswordRequirements,
} from "../components/PasswordRequirements";
import { getApiErrorMessage } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { evaluatePassword } from "../utils/passwordValidation";

export default function ResetPasswordPage() {
  const { verifyResetOtp, forgotPassword, resetPassword } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const initialEmail = location.state?.email || "";
  const [email, setEmail] = useState(initialEmail);
  const [otp, setOtp] = useState("");
  const [resetToken, setResetToken] = useState(location.state?.resetToken || "");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(location.state?.resendAfterSeconds || 0);
  const [error, setError] = useState("");
  const [status, setStatus] = useState(location.state?.message || "");
  const passwordEval = evaluatePassword(newPassword);
  const passwordsMatch =
    Boolean(confirmPassword) && newPassword === confirmPassword;
  const canSubmitReset = passwordEval.allValid && passwordsMatch;

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  async function handleVerifyCode(event) {
    event.preventDefault();
    setError("");
    setStatus("");

    if (!email.trim()) {
      setError("Please enter your email address.");
      return;
    }

    try {
      setPending(true);
      const res = await verifyResetOtp({ email: email.trim(), otp: otp.trim() });
      setResetToken(res.resetToken);
      setStatus(res.message || "Code verified. Choose a new password.");
    } catch (err) {
      setError(getApiErrorMessage(err, "Invalid reset code"));
    } finally {
      setPending(false);
    }
  }

  async function handleResend() {
    setError("");
    setStatus("");

    if (!email.trim()) {
      setError("Please enter your email address first.");
      return;
    }

    try {
      setResending(true);
      const res = await forgotPassword(email.trim());
      setStatus(res.message || "If that email is registered, we have sent a new code.");
      setCooldown(res.resendAfterSeconds || 60);
    } catch (err) {
      setError(getApiErrorMessage(err, "Could not resend reset code"));
    } finally {
      setResending(false);
    }
  }

  async function handleResetSubmit(event) {
    event.preventDefault();
    setError("");
    setStatus("");

    if (!passwordEval.allValid) {
      setError(passwordEval.firstError || "New password does not meet requirements.");
      return;
    }

    if (!passwordsMatch) {
      setError("Passwords do not match.");
      return;
    }

    try {
      setPending(true);
      const res = await resetPassword({
        email: email.trim(),
        resetToken,
        newPassword,
        confirmPassword,
      });
      setStatus(res.message || "Password reset successful. Redirecting to sign in...");
      setTimeout(() => navigate("/login", { replace: true }), 1200);
    } catch (err) {
      setError(getApiErrorMessage(err, "Could not reset password"));
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthShell
      title="Reset password."
      subtitle={
        resetToken
          ? "Choose a new password for your account."
          : "Verify the six-digit reset code sent to your email."
      }
      error={error}
      status={status}
      footer={
        <p>
          {!resetToken && (
            <>
              <button
                type="button"
                className="quiet text-button"
                disabled={resending || cooldown > 0}
                onClick={handleResend}
              >
                {resending
                  ? "Sending..."
                  : cooldown > 0
                    ? `Resend code (${cooldown}s)`
                    : "Resend code"}
              </button>{" "}
              ·{" "}
            </>
          )}
          <Link className="quiet" to="/login">
            Back to sign in
          </Link>
        </p>
      }
    >
      {!resetToken ? (
        <form onSubmit={handleVerifyCode}>
          {!initialEmail && (
            <Field
              label="Email address"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          )}
          <Field
            label="Reset code"
            className="code"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            autoComplete="one-time-code"
            placeholder="000000"
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
            required
          />
          <Button type="submit" disabled={pending}>
            {pending ? "Verifying code..." : "Verify reset code ↗"}
          </Button>
        </form>
      ) : (
        <form onSubmit={handleResetSubmit}>
          <Field
            label="New password"
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
          />
          <PasswordRequirements password={newPassword} />
          <Field
            label="Confirm password"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
          />
          <PasswordMatchStatus
            password={newPassword}
            confirmPassword={confirmPassword}
          />
          <Button type="submit" disabled={pending || !canSubmitReset}>
            {pending ? "Updating password..." : "Reset password"}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
