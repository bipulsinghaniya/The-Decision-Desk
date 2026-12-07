export default function ResearchHero({ children }) {
  return (
    <section className="research-hero-stage" aria-labelledby="hero-heading">
      <div className="hero-backdrop" aria-hidden="true">
        <div className="hero-grid" />
        <div className="hero-glow" />
        <div className="hero-orbit hero-orbit-outer" />
        <div className="hero-orbit hero-orbit-inner" />
        <span className="hero-particle hero-particle-1" />
        <span className="hero-particle hero-particle-2" />
        <span className="hero-particle hero-particle-3" />
      </div>

      <div className="research-hero-content">
        <p className="hero-kicker">AI RESEARCH INTELLIGENCE</p>
        <h1 id="hero-heading" className="hero-title">
          <span>Beyond the Numbers.</span>
          <span className="hero-title-accent">Closer to the Truth.</span>
        </h1>
        <p className="hero-lead">
          Multiple AI agents. Verified evidence. Informed decisions.
        </p>
        <p className="hero-sublead">
          Your intelligent company research workspace.
        </p>

        {children}
      </div>
    </section>
  );
}
