type BlockingVariant = "error" | "warning" | "info";

const VARIANT_CLASSES: Record<BlockingVariant, string> = {
  error: "border-danger-border bg-danger-surface text-danger",
  warning: "border-warn-border bg-warn-surface text-warn",
  info: "border-border-subtle bg-surface text-foreground",
};

/**
 * SDD section 3, "messaggistica di blocco": every blocked operation
 * (insufficient stock, missing data, invalid discount, unit mismatch) must
 * show a clear reason. `reason` is required, not optional — a blocking
 * banner with no explanation cannot be constructed, which is the whole
 * point of the SDD requirement.
 */
export function BlockingBanner({
  title,
  reason,
  variant = "error",
}: {
  title: string;
  reason: string;
  variant?: BlockingVariant;
}) {
  return (
    <div role="alert" className={`rounded border p-4 text-sm ${VARIANT_CLASSES[variant]}`}>
      <p className="font-medium">{title}</p>
      <p className="mt-1">{reason}</p>
    </div>
  );
}
