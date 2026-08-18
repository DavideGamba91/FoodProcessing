/**
 * The discount cascade (RF-05, RF-06, RF-07).
 *
 * Pure, zero imports, no "use client"/"use server" directive. This exact
 * module is imported by both the New Sale client form (for the live totals
 * preview) and the POST /api/sales route handler (whose result is what
 * actually persists). There is exactly one implementation of the cascade, so
 * the two cannot disagree — the client number is a preview, never trusted.
 *
 * Money is integer minor units (tambala, MWK x100); quantities are integer
 * milli-units (x1000). IEEE-754 doubles drift across a 50-line percentage
 * cascade, and RF-06 allows at most 0.01 MWK of rounding deviation, so all
 * arithmetic here is integer.
 *
 * Rounding points — fixed, and the only rounding that happens anywhere:
 *   1. Round each line's gross (unitPrice x quantity) once, before discount.
 *   2. Apply the line discount, then round once.
 *   3. Sum the rounded line nets.
 *   4. Apply the total discount to that sum, then round once, final.
 * No other rounding occurs. Every step below states which point it is.
 */

export type DiscountType = "PERCENTAGE" | "FIXED_AMOUNT";

export interface Discount {
  type: DiscountType;
  /** Percentage as 0-100, or a fixed amount in minor units. */
  value: number;
}

export interface CalcLineInput {
  /** Minor units (tambala). */
  unitPriceMinor: number;
  /** Milli-units (x1000). */
  quantityMilli: number;
  discount: Discount;
}

export interface CalcSaleInput {
  lines: CalcLineInput[];
  totalDiscount: Discount;
}

export type CalcError =
  | { kind: "NO_LINES" }
  | { kind: "TOO_MANY_LINES"; count: number }
  | { kind: "LINE_PERCENTAGE_OUT_OF_RANGE"; lineIndex: number }
  | { kind: "LINE_DISCOUNT_EXCEEDS_LINE_TOTAL"; lineIndex: number }
  | { kind: "TOTAL_PERCENTAGE_OUT_OF_RANGE" }
  | { kind: "TOTAL_DISCOUNT_EXCEEDS_SUBTOTAL" };

export interface CalcLineResult {
  /** Rounding point 1: unitPrice x quantity, rounded to the nearest minor unit. */
  grossMinor: number;
  discountMinor: number;
  /** Rounding point 2: gross minus discount, rounded. Never negative. */
  netMinor: number;
}

export interface CalcSaleResult {
  lines: CalcLineResult[];
  /** Sum of all line nets (already rounded at point 2). */
  subtotalMinor: number;
  totalDiscountMinor: number;
  /** Rounding point 4: subtotal minus total discount, rounded. Never negative. */
  netTotalMinor: number;
  errors: CalcError[];
}

export const MAX_SALE_LINES = 50;

/** Rounds to the nearest integer minor unit — this is where "rounding point" language refers to. */
function roundMinor(value: number): number {
  return Math.round(value);
}

/**
 * Computes one line's gross, discount amount, and net total.
 * Returns null in `netMinor`'s place (via the errors array upstream) if the
 * discount is illegal; this function still returns a best-effort result so
 * the caller can display it, but callers must check `validateSale`'s errors
 * before treating a `CalcSaleResult` as safe to persist.
 */
function computeLine(input: CalcLineInput): CalcLineResult {
  // Rounding point 1.
  const grossMinor = roundMinor(
    (input.unitPriceMinor * input.quantityMilli) / 1000,
  );

  let discountMinor: number;
  if (input.discount.type === "PERCENTAGE") {
    discountMinor = roundMinor((grossMinor * input.discount.value) / 100);
  } else {
    discountMinor = roundMinor(input.discount.value);
  }

  // Rounding point 2. Never negative, regardless of an illegal discount —
  // validation (below) is what rejects the illegal input; this keeps the
  // preview sane rather than surfacing a negative number.
  const netMinor = Math.max(0, grossMinor - discountMinor);

  return { grossMinor, discountMinor, netMinor };
}

function validateLine(input: CalcLineInput, grossMinor: number, lineIndex: number): CalcError[] {
  const errors: CalcError[] = [];
  if (input.discount.type === "PERCENTAGE") {
    if (input.discount.value < 0 || input.discount.value > 100) {
      errors.push({ kind: "LINE_PERCENTAGE_OUT_OF_RANGE", lineIndex });
    }
  } else {
    if (input.discount.value < 0 || input.discount.value > grossMinor) {
      errors.push({ kind: "LINE_DISCOUNT_EXCEEDS_LINE_TOTAL", lineIndex });
    }
  }
  return errors;
}

/**
 * Runs the full cascade: line discounts first, then the total discount on
 * the sum of already-discounted lines. Returns the computed result alongside
 * every validation error found; the result is still populated even when
 * errors are present, but a non-empty `errors` array means the sale must be
 * rejected in full — nothing partial is ever persisted (RF-25).
 */
export function calculateSale(input: CalcSaleInput): CalcSaleResult {
  const errors: CalcError[] = [];

  if (input.lines.length === 0) {
    errors.push({ kind: "NO_LINES" });
  }
  if (input.lines.length > MAX_SALE_LINES) {
    errors.push({ kind: "TOO_MANY_LINES", count: input.lines.length });
  }

  const lines = input.lines.map((line, lineIndex) => {
    const result = computeLine(line);
    errors.push(...validateLine(line, result.grossMinor, lineIndex));
    return result;
  });

  // Rounding point 3: sum of already-rounded line nets. No further rounding
  // is introduced by the sum itself since each addend is already an integer.
  const subtotalMinor = lines.reduce((sum, l) => sum + l.netMinor, 0);

  let totalDiscountMinor: number;
  if (input.totalDiscount.type === "PERCENTAGE") {
    if (input.totalDiscount.value < 0 || input.totalDiscount.value > 100) {
      errors.push({ kind: "TOTAL_PERCENTAGE_OUT_OF_RANGE" });
    }
    // Rounding point 4.
    totalDiscountMinor = roundMinor(
      (subtotalMinor * input.totalDiscount.value) / 100,
    );
  } else {
    if (input.totalDiscount.value < 0 || input.totalDiscount.value > subtotalMinor) {
      errors.push({ kind: "TOTAL_DISCOUNT_EXCEEDS_SUBTOTAL" });
    }
    totalDiscountMinor = roundMinor(input.totalDiscount.value);
  }

  const netTotalMinor = Math.max(0, subtotalMinor - totalDiscountMinor);

  return { lines, subtotalMinor, totalDiscountMinor, netTotalMinor, errors };
}
