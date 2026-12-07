import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import AuthShell from "../components/AuthShell";
import Button from "../components/Button";
import Field from "../components/Field";
import { getApiErrorMessage } from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function VerifyEmailPage() {
  const { verifyOtp, resendOtp } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const initialEmail = location.state?.email || "";
  const [email, setEmail] = useState(initialEmail);
  const [otp, setOtp] = useState("");
  const [pending, setPending] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(location.state?.resendAfterSeconds || 0);
  const [error, setError] = useState("");
  const [status, setStatus] = useState(
    initialEmail ? `We sent a 6-digit code to ${initialEmail}.` : ""
  );

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setStatus("");

    if (!email.trim()) {
      setError("Please enter the email address you signed up with.");
      return;
    }

    try {
      setPending(true);
      await verifyOtp({ email: email.trim(), otp: otp.trim() });
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, "Verification failed"));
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
      const res = await resendOtp(email.trim());
      setStatus(res.message || "A new verification code has been sent.");
      setCooldown(res.resendAfterSeconds || 30);
    } catch (err) {
      setError(getApiErrorMessage(err, "Could not resend code"));
    } finally {
      setResending(false);
    }
  }

  return (
    <AuthShell
      title="Verify your email."
      subtitle="Enter the six-digit code sent to your email."
      error={error}
      status={status}
      footer={
        <p>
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
          <Link className="quiet" to="/signup">
            Back to sign up
          </Link>
        </p>
      }
    >
      <form onSubmit={handleSubmit}>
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
          label="Verification code"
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
          {pending ? "Verifying..." : "Verify email ↗"}
        </Button>
      </form>
    </AuthShell>
  );
}
