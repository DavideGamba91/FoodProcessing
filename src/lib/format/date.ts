/**
 * Date parsing and formatting.
 *
 * All dates are handled at UTC midnight internally, never local time. A sale
 * entered in Malawi (UTC+2) shortly after local midnight would otherwise
 * store and display as the previous day if a local-time Date were used.
 *
 * formatDate deliberately does NOT use Intl.DateTimeFormat or
 * toLocaleDateString: under 'en-US' those render mm/dd/yyyy, and the SDD
 * requires dd/mm/yyyy unconditionally, regardless of host locale.
 */

/**
 * Parses a "yyyy-mm-dd" string (the wire value of <input type="date">) into a
 * UTC-midnight Date, rejecting non-calendar dates (RF-10) such as 2026-02-31.
 *
 * The rejection works by round-tripping: JS's Date constructor silently
 * rolls an out-of-range day/month forward (31 Feb becomes 3 Mar), so the
 * fix is to reconstruct the date and check the components read back
 * unchanged.
 */
export function parseIsoDateStrict(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const date = new Date(Date.UTC(year, month - 1, day));

  const roundTripOk =
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;

  return roundTripOk ? date : null;
}

/** "dd/mm/yyyy" — the sanctioned way to display a date, independent of locale. */
export function formatDate(d: Date): string {
  const day = String(d.getUTCDate()).padStart(2, "0");
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const year = d.getUTCFullYear();
  return `${day}/${month}/${year}`;
}

/** "dd/mm/yyyy HH:mm" — for audit log timestamps and other date+time displays. */
export function formatDateTime(d: Date): string {
  const hours = String(d.getUTCHours()).padStart(2, "0");
  const minutes = String(d.getUTCMinutes()).padStart(2, "0");
  return `${formatDate(d)} ${hours}:${minutes}`;
}

/** "yyyy-mm-dd" — for populating <input type="date"> value attributes. */
export function toDateInputValue(d: Date): string {
  const day = String(d.getUTCDate()).padStart(2, "0");
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const year = d.getUTCFullYear();
  return `${year}-${month}-${day}`;
}
