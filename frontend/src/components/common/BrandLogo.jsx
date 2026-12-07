import { APP_CONFIG } from "../../config/app.js";

const SIZE_MAP = {
  sm: 32,
  md: 38,
  lg: 48,
};

export function DDSealSvg({ size = 36, className = "", decorative = false }) {
  const px = typeof size === "number" ? size : SIZE_MAP[size] || 36;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 120 120"
      width={px}
      height={px}
      fill="none"
      className={className}
      aria-hidden={decorative ? "true" : undefined}
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : `${APP_CONFIG.productName} DD seal`}
    >
      <circle
        cx="60"
        cy="60"
        r="55"
        fill="#06130E"
        stroke="currentColor"
        strokeWidth="3.5"
      />
      <circle
        cx="60"
        cy="60"
        r="48"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeOpacity="0.65"
      />
      <text
        x="60"
        y="74"
        textAnchor="middle"
        fill="currentColor"
        fontFamily="Georgia, 'Times New Roman', serif"
        fontSize="44"
        fontWeight="700"
        letterSpacing="-2"
      >
        DD
      </text>
    </svg>
  );
}

export default function BrandLogo({
  size = "md",
  iconOnly = false,
  showTagline = false,
  className = "",
}) {
  return (
    <span className={`brand-logo ${className}`.trim()}>
      <DDSealSvg size={size} className="brand-seal" decorative />
      {!iconOnly && (
        <span className="brand-wordmark">
          <span className="brand-name">{APP_CONFIG.productName}</span>
          {showTagline && (
            <span className="brand-tagline">{APP_CONFIG.tagline}</span>
          )}
        </span>
      )}
    </span>
  );
}
