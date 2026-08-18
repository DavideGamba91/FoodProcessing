import { IconSuccess, IconBlock, IconWarn } from "@/components/ui/icons";

type BadgeTone = "neutral" | "success" | "danger" | "warn";

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: "bg-surface text-muted border-border-subtle",
  success: "bg-success-surface text-success border-transparent",
  danger: "bg-danger-surface text-danger border-danger-border",
  warn: "bg-warn-surface text-warn border-warn-border",
};

/**
 * Meaningful tones carry an icon as well as a colour, so status survives
 * greyscale printing and colour-vision differences — the app blocks
 * operations constantly by design, and red/green is the most common
 * colour-vision axis. Neutral is a plain label carrying no signal, so it
 * gets no icon.
 *
 * The icon is aria-hidden: the adjacent text already carries the meaning,
 * and announcing both is redundant for screen-reader users.
 */
const TONE_ICONS: Record<BadgeTone, typeof IconSuccess | null> = {
  neutral: null,
  success: IconSuccess,
  danger: IconBlock,
  warn: IconWarn,
};

/** Status pills — e.g. active/inactive, customer type. */
export function Badge({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: BadgeTone;
}) {
  const Icon = TONE_ICONS[tone];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-medium ${TONE_CLASSES[tone]}`}
    >
      {Icon && <Icon size={12} aria-hidden="true" />}
      {children}
    </span>
  );
}
