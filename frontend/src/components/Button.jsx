import { Link } from "react-router-dom";

export default function Button({
  children,
  to,
  variant = "primary",
  size = "default",
  className = "",
  type = "button",
  ...props
}) {
  const classes = [
    "button",
    variant === "secondary" ? "secondary" : "",
    size === "small" ? "small" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  if (to) {
    return (
      <Link className={classes} to={to} {...props}>
        {children}
      </Link>
    );
  }

  return (
    <button className={classes} type={type} {...props}>
      {children}
    </button>
  );
}
