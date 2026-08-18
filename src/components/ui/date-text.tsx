import { formatDate, formatDateTime } from "@/lib/format/date";

/**
 * The only sanctioned way to render a date. Always dd/mm/yyyy, independent
 * of host locale — see the note in lib/format/date.ts on why Intl is not
 * used here.
 */
export function DateText({
  value,
  withTime = false,
  className,
}: {
  value: Date;
  withTime?: boolean;
  className?: string;
}) {
  return <span className={className}>{withTime ? formatDateTime(value) : formatDate(value)}</span>;
}
