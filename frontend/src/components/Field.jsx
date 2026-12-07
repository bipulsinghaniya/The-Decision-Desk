import { useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export default function Field({ label, id, className = "", type = "text", ...inputProps }) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const isPassword = type === "password";
  const [visible, setVisible] = useState(false);

  return (
    <label htmlFor={inputId}>
      <span>{label}</span>
      {isPassword ? (
        <div className="password-field-wrap">
          <input
            id={inputId}
            type={visible ? "text" : "password"}
            className={`password-input ${className}`.trim()}
            {...inputProps}
          />
          <button
            type="button"
            className="password-toggle-btn"
            aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
            aria-pressed={visible}
            onClick={() => setVisible((prev) => !prev)}
          >
            {visible ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
          </button>
        </div>
      ) : (
        <input id={inputId} type={type} className={className} {...inputProps} />
      )}
    </label>
  );
}
