/**
 * Money formatting and parsing for MWK amounts.
 *
 * All money in this codebase is carried as integer minor units ("tambala",
 * MWK x100) once past the database boundary, so arithmetic never touches
 * floating point. This module is the only place a minor-unit integer is
 * converted to or from a human-facing string.
 *
 * `Intl.NumberFormat('en-US', { style: 'currency', currency: 'MWK' })` is
 * deliberately NOT used: ICU renders the MWK currency symbol inconsistently
 * across Node/browser builds (sometimes "MK", sometimes "MWK"), and the SDD
 * requires "MWK" literally. Formatting the number and prefixing "MWK "
 * manually is exact and portable.
 */

const numberFormatter = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Converts integer minor units (tambala) to major units (MWK) as a number. */
function minorToMajor(minorUnits: number): number {
  return minorUnits / 100;
}

/** "MWK 12,345.67" — the sanctioned way to render an amount with its currency. */
export function formatMWK(minorUnits: number): string {
  return `MWK ${numberFormatter.format(minorToMajor(minorUnits))}`;
}

/** "12,345.67" — no currency prefix, for table columns with a "MWK" header. */
export function formatMWKPlain(minorUnits: number): string {
  return numberFormatter.format(minorToMajor(minorUnits));
}

/**
 * Parses user input (e.g. from a MoneyInput) into integer minor units.
 * Accepts optional thousands separators and up to 2 decimal places.
 * Returns null for anything else, including more than 2 decimals, so the
 * caller can surface a validation message rather than silently rounding.
 */
export function parseMoneyInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === "") return null;

  // Strip thousands separators (commas), then validate the remaining shape.
  const withoutSeparators = trimmed.replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(withoutSeparators)) return null;

  const [wholePart, fractionPart = ""] = withoutSeparators.split(".");
  const paddedFraction = fractionPart.padEnd(2, "0");
  const minorUnits = Number(wholePart) * 100 + Number(paddedFraction);

  return Number.isSafeInteger(minorUnits) ? minorUnits : null;
}
