import { IconBlock, IconWarn, IconInfo } from "@/components/ui/icons";

type BlockingVariant = "error" | "warning" | "info";

const VARIANT_CLASSES: Record<BlockingVariant, string> = {
  error: "border-danger-border bg-danger-surface text-danger",
  warning: "border-warn-border bg-warn-surface text-warn",
  info: "border-border-subtle bg-surface text-foreground",
};

const VARIANT_ICONS: Record<BlockingVariant, typeof IconBlock> = {
  error: IconBlock,
  warning: IconWarn,
  info: IconInfo,
};

/**
 * SDD section 3, "messaggistica di blocco": every blocked operation
 * (insufficient stock, missing data, invalid discount, unit mismatch) must
 * show a clear reason. `reason` is required, not optional — a blocking
 * banner with no explanation cannot be constructed, which is the whole
 * point of the SDD requirement.
 *
 * `details` carries the full list of problems in one render, which is what
 * RF-12 demands: all missing fields reported together, never just the first.
 *
 * The icon is aria-hidden — role="alert" plus the text already convey this
 * to assistive technology — but it means the variant is not signalled by
 * colour alone for sighted users.
 */
export function BlockingBanner({
  title,
  reason,
  variant = "error",
  details,
}: {
  title: string;
  reason: string;
  variant?: BlockingVariant;
  details?: string[];
}) {
  const Icon = VARIANT_ICONS[variant];
  return (
    <div
      role="alert"
      className={`flex gap-3 rounded border p-4 text-sm ${VARIANT_CLASSES[variant]}`}
    >
      <Icon size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
      <div>
        <p className="font-medium">{title}</p>
        <p className="mt-1">{reason}</p>
        {details && details.length > 0 && (
          <ul className="mt-2 list-disc pl-5">
            {details.map((detail) => (
              <li key={detail}>{detail}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
