type BadgeTone = "neutral" | "success" | "danger" | "warn";

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: "bg-surface text-muted border-border-subtle",
  success: "bg-success-surface text-success border-transparent",
  danger: "bg-danger-surface text-danger border-danger-border",
  warn: "bg-warn-surface text-warn border-warn-border",
};

/** Status pills — e.g. active/inactive, customer type. */
export function Badge({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: BadgeTone;
}) {
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium ${TONE_CLASSES[tone]}`}
    >
      {children}
    </span>
  );
}
