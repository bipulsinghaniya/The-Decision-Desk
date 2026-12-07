import OrbitArt from "./OrbitArt";

export default function AuthShell({ title, subtitle, error, status, children, footer }) {
  return (
    <section className="auth-grid">
      <aside className="auth-art">
        <OrbitArt />
        <div className="auth-note">
          <h2>
            Company research,
            <br />
            <em>with sources in sight.</em>
          </h2>
          <p>Financials, competition and risks in a single workspace.</p>
        </div>
      </aside>

      <div className="auth-stack">
        <div className="form-panel">
          <h1>{title}</h1>
          {subtitle && <p>{subtitle}</p>}
          {children}
          {error && (
            <p className="feedback error" role="alert">
              {error}
            </p>
          )}
          {status && !error && (
            <p className="feedback" role="status">
              {status}
            </p>
          )}
          {footer}
        </div>
      </div>
    </section>
  );
}
