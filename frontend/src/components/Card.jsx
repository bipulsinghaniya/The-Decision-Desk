export default function Card({ children, className = "", as: Component = "article", ...props }) {
  const classes = ["card", className].filter(Boolean).join(" ");
  return (
    <Component className={classes} {...props}>
      {children}
    </Component>
  );
}
