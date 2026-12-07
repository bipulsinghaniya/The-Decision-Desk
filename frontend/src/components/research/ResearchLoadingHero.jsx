import { forwardRef, useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import Button from "../Button";

export const LOADING_MESSAGES = [
  "Great decisions begin with great research.",
  "Going beyond the headlines to uncover meaningful insights.",
  "Every piece of evidence matters.",
  "Turning complex information into clear insights.",
  "Good research takes care, not shortcuts.",
  "Building a clearer picture, one insight at a time.",
  "Understanding the business beyond the numbers.",
  "Bringing research and intelligence together.",
];

const ResearchLoadingHero = forwardRef(function ResearchLoadingHero(
  { company = "Company", active = true },
  ref
) {
  const [messageIndex, setMessageIndex] = useState(0);

  useEffect(() => {
    if (!active) return undefined;

    const intervalId = window.setInterval(() => {
      setMessageIndex((prev) => (prev + 1) % LOADING_MESSAGES.length);
    }, 5000);

    return () => window.clearInterval(intervalId);
  }, [active]);

  return (
    <section
      ref={ref}
      className={`research-loading-hero live-progress-anchor ${active ? "is-animating" : "is-stopped"}`}
      aria-labelledby="research-loading-heading"
    >
      <div className="research-loading-glow" aria-hidden="true" />

      <div className="research-loading-top">
        <Button to="/dashboard" variant="secondary" size="small">
          Back to Search
        </Button>
      </div>

      <div className="research-loading-center">
        <div className="loading-seal-stage" aria-hidden="true">
          <svg
            className="loading-orbital-svg"
            viewBox="0 0 220 220"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <radialGradient id="ddSealGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#34D399" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#34D399" stopOpacity="0" />
              </radialGradient>
            </defs>

            <circle cx="110" cy="110" r="92" fill="url(#ddSealGlow)" />

            <g className="orbital-ring orbital-ring-1">
              <circle
                cx="110"
                cy="110"
                r="96"
                stroke="#34D399"
                strokeOpacity="0.24"
                strokeWidth="1"
                strokeDasharray="6 8"
              />
              <circle cx="110" cy="14" r="3.5" fill="#6EE7B7" />
            </g>

            <g className="orbital-ring orbital-ring-2">
              <ellipse
                cx="110"
                cy="110"
                rx="90"
                ry="44"
                transform="rotate(30 110 110)"
                stroke="#34D399"
                strokeOpacity="0.32"
                strokeWidth="1.2"
              />
              <circle cx="188" cy="155" r="3.5" fill="#34D399" />
            </g>

            <g className="orbital-ring orbital-ring-3">
              <ellipse
                cx="110"
                cy="110"
                rx="90"
                ry="44"
                transform="rotate(-30 110 110)"
                stroke="#6EE7B7"
                strokeOpacity="0.28"
                strokeWidth="1.2"
              />
              <circle cx="32" cy="155" r="3" fill="#A7F3D0" />
            </g>

            <circle
              cx="110"
              cy="110"
              r="54"
              fill="#06130E"
              stroke="#34D399"
              strokeWidth="2.35"
              className="loading-seal-core"
            />
            <circle
              cx="110"
              cy="110"
              r="44.6"
              stroke="#34D399"
              strokeWidth="2"
              strokeDasharray="2.8 0.9 1.6 0.7 3.5 1.3"
              strokeOpacity="0.85"
            />
            <text
              x="110"
              y="123"
              textAnchor="middle"
              fill="#34D399"
              fontFamily="Georgia, 'Times New Roman', serif"
              fontSize="40"
              fontWeight="700"
              letterSpacing="-2"
            >
              DD
            </text>
          </svg>
        </div>

        <p className="research-loading-kicker">AI RESEARCH IN PROGRESS</p>
        <h1 id="research-loading-heading" className="research-loading-title">
          Analyzing <span className="loading-company-name">{company}</span>
        </h1>
        <p className="research-loading-subtitle">
          Our AI research committee is working on your report.
        </p>

        <div className="loading-shimmer-track" aria-hidden="true">
          <div className="loading-shimmer-bar" />
        </div>

        <div className="loading-message-slot" aria-live="polite">
          <p key={messageIndex} className="loading-message-text">
            <Sparkles size={15} className="loading-message-icon" aria-hidden="true" />
            <span>{LOADING_MESSAGES[messageIndex]}</span>
          </p>
        </div>

        <div className="loading-message-dots" aria-hidden="true">
          {LOADING_MESSAGES.map((msg, idx) => (
            <span
              key={msg}
              className={`loading-dot ${idx === messageIndex ? "is-active" : ""}`}
            />
          ))}
        </div>

        <p className="research-loading-caption">
          Evidence-driven research. Thoughtful analysis.
        </p>
      </div>
    </section>
  );
});

export default ResearchLoadingHero;
