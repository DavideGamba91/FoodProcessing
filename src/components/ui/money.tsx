import { formatMWKPlain } from "@/lib/format/money";

/**
 * The only sanctioned way to render an amount. Centralising it here turns
 * the "100% of amounts shown with exactly 2 decimals" acceptance criterion
 * into something a code review can actually check by grepping for direct
 * number interpolation instead.
 */
export function Money({
  valueMinor,
  className,
}: {
  valueMinor: number;
  className?: string;
}) {
  return <span className={`tabular ${className ?? ""}`.trim()}>{formatMWKPlain(valueMinor)}</span>;
}
