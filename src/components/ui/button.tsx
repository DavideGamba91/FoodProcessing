import type { ButtonHTMLAttributes } from "react";

type ButtonVariant = "primary" | "secondary" | "danger";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: "bg-accent text-white hover:bg-accent-hover",
  secondary: "border border-border-subtle hover:bg-surface",
  danger: "bg-danger text-white hover:opacity-90",
};

export function Button({
  variant = "primary",
  pending = false,
  className,
  children,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  pending?: boolean;
}) {
  return (
    <button
      {...rest}
      disabled={disabled || pending}
      className={`rounded px-4 py-2 text-sm font-medium disabled:opacity-60 ${VARIANT_CLASSES[variant]} ${className ?? ""}`.trim()}
    >
      {children}
    </button>
  );
}
