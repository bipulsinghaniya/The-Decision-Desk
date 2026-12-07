import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import AuthShell from "../components/AuthShell";
import Button from "../components/Button";
import Field from "../components/Field";
import GoogleSignInButton from "../components/GoogleSignInButton";
import { getApiErrorMessage } from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function LoginPage() {
  const { login, googleLogin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || "/dashboard";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    try {
      setPending(true);
      await login(email.trim(), password);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, "Invalid email or password"));
    } finally {
      setPending(false);
    }
  }

  async function handleGoogleCredential(credential) {
    setError("");
    try {
      setPending(true);
      await googleLogin(credential);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, "Google sign-in failed"));
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthShell
      title="Welcome back."
      subtitle="Sign in to your research workspace."
      error={error}
      footer={
        <p>
          New here?{" "}
          <Link className="quiet" to="/signup">
            Create an account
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
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <Link className="quiet end" to="/forgot-password">
          Forgot password?
        </Link>
        <Button type="submit" disabled={pending}>
          {pending ? "Signing in..." : "Sign in ↗"}
        </Button>
      </form>
    </AuthShell>
  );
}
