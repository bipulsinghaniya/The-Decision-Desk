import { useId } from "react";

export default function Field({ label, id, className = "", ...inputProps }) {
  const generatedId = useId();
  const inputId = id || generatedId;

  return (
    <label htmlFor={inputId}>
      <span>{label}</span>
      <input id={inputId} className={className} {...inputProps} />
    </label>
  );
}
