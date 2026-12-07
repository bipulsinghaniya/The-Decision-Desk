export const PASSWORD_RULES = [
  {
    id: "minLength",
    label: "Minimum 8 characters",
    test: (value) => value.length >= 8,
  },
  {
    id: "uppercase",
    label: "At least one uppercase letter",
    test: (value) => /[A-Z]/.test(value),
  },
  {
    id: "number",
    label: "At least one number",
    test: (value) => /[0-9]/.test(value),
  },
  {
    id: "special",
    label: "At least one special character",
    test: (value) => /[^A-Za-z0-9]/.test(value),
  },
];

export function evaluatePassword(password = "") {
  const str = String(password || "");
  const checks = PASSWORD_RULES.map((rule) => ({
    id: rule.id,
    label: rule.label,
    satisfied: rule.test(str),
  }));
  const firstFailed = checks.find((item) => !item.satisfied) || null;
  return {
    checks,
    allValid: checks.every((item) => item.satisfied),
    firstError: firstFailed ? firstFailed.label : "",
  };
}
