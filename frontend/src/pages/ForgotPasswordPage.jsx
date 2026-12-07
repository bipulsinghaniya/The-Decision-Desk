import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AuthShell from "../components/AuthShell";
import Button from "../components/Button";
import Field from "../components/Field";
import { getApiErrorMessage } from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function ForgotPasswordPage() {
  const { forgotPassword } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    try {
      setPending(true);
      const cleanEmail = email.trim();
      const res = await forgotPassword(cleanEmail);
      navigate("/reset-password", {
        state: {
          email: cleanEmail,
          message: res.message,
          resendAfterSeconds: res.resendAfterSeconds || 60,
        },
      });
    } catch (err) {
      setError(getApiErrorMessage(err, "Could not request password reset"));
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthShell
      title="Forgot password?"
      subtitle="Enter the email address for your account."
      error={error}
      footer={
        <p>
          <Link className="quiet" to="/login">
            Back to sign in
          </Link>
        </p>
      }
    >
      <form onSubmit={handleSubmit}>
        <Field
          label="Email address"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <Button type="submit" disabled={pending}>
          {pending ? "Sending reset code..." : "Request reset"}
        </Button>
      </form>
    </AuthShell>
  );
}
