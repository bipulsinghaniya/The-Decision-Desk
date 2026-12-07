import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AuthShell from "../components/AuthShell";
import Button from "../components/Button";
import Field from "../components/Field";
import GoogleSignInButton from "../components/GoogleSignInButton";
import { getApiErrorMessage } from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function SignupPage() {
  const { register, googleLogin } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    if (import.meta.env.DEV) {
      console.log("[FRONTEND 01] Signup form submitted");
    }

    if (password.length < 6) {
      setError("Password must be at least 6 characters");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    if (import.meta.env.DEV) {
      console.log("[FRONTEND 02] Form validation passed");
    }

    try {
      setPending(true);
      const cleanEmail = email.trim();
      const res = await register({
        name: name.trim(),
        email: cleanEmail,
        password,
        confirmPassword,
      });
      navigate("/verify-email", {
        state: {
          email: res.email || cleanEmail,
          resendAfterSeconds: res.resendAfterSeconds || 30,
        },
      });
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error("[FRONTEND ERROR] HTTP status, error code and sanitized error message", {
          status: err?.response?.status ?? null,
          code: err?.code ?? null,
          message: getApiErrorMessage(err, "Could not create account"),
        });
      }
      setError(getApiErrorMessage(err, "Could not create account"));
    } finally {
      setPending(false);
    }
  }

  async function handleGoogleCredential(credential) {
    setError("");
    try {
      setPending(true);
      await googleLogin(credential);
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, "Google sign-in failed"));
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthShell
      title="Create an account."
      subtitle="Set up your research workspace."
      error={error}
      footer={
        <p>
          Already registered?{" "}
          <Link className="quiet" to="/login">
            Sign in
          </Link>
        </p>
      }
    >
      <GoogleSignInButton
        disabled={pending}
        onCredential={handleGoogleCredential}
        onError={(msg) => setError(msg)}
      />

      <div className="divider">or continue with email</div>

      <form onSubmit={handleSubmit}>
        <Field
          label="Full name"
          autoComplete="name"
          placeholder="Your name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
        <Field
          label="Email address"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <Field
          label="Password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <Field
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          required
        />
        <Button type="submit" disabled={pending}>
          {pending ? "Sending verification code..." : "Create account ↗"}
        </Button>
      </form>
    </AuthShell>
  );
}
