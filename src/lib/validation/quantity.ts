/**
 * Quantity validation, unit-of-measure aware (RF-08, RF-18).
 *
 * The database stores every quantity in one Decimal(12,3) column regardless
 * of unit, so the integer-vs-3-decimal rule is enforced here, not by a
 * column constraint. Quantities are carried internally as integer milli-units
 * (value x1000) for the same reason money is carried as minor units: exact
 * arithmetic with no floating-point drift.
 */

import type { UnitOfMeasure } from "@prisma/client";

export type QuantityError =
  | "NOT_A_NUMBER"
  | "NOT_POSITIVE"
  | "PIECE_MUST_BE_INTEGER"
  | "KG_TOO_MANY_DECIMALS"
  | "UNIT_MISMATCH";

export interface QuantityValidationResult {
  valid: boolean;
  error?: QuantityError;
  /** Present only when valid: the quantity as integer milli-units. */
  milliUnits?: number;
}

/**
 * Validates a raw quantity string against a product's unit of measure.
 *
 * PIECE: must be a positive integer (0 decimal places).
 * KG: must be positive, up to 3 decimal places.
 *
 * `productUnit` and `movementUnit` are checked for equality by the caller
 * before this function runs, or passed as the same value — RF-18 requires
 * every load/sale movement's unit to match the product's fixed unit exactly.
 */
export function validateQuantity(
  raw: string,
  unit: UnitOfMeasure,
): QuantityValidationResult {
  const trimmed = raw.trim();
  if (trimmed === "" || !/^\d+(\.\d+)?$/.test(trimmed)) {
    return { valid: false, error: "NOT_A_NUMBER" };
  }

  const numeric = Number(trimmed);
  if (!(numeric > 0)) {
    return { valid: false, error: "NOT_POSITIVE" };
  }

  const [wholePart, fractionPart = ""] = trimmed.split(".");

  if (unit === "PIECE") {
    if (fractionPart.length > 0) {
      return { valid: false, error: "PIECE_MUST_BE_INTEGER" };
    }
    return { valid: true, milliUnits: Number(wholePart) * 1000 };
  }

  // unit === "KG"
  if (fractionPart.length > 3) {
    return { valid: false, error: "KG_TOO_MANY_DECIMALS" };
  }
  const paddedFraction = fractionPart.padEnd(3, "0");
  const milliUnits = Number(wholePart) * 1000 + Number(paddedFraction);
  return { valid: true, milliUnits };
}

/**
 * Like validateQuantity(), but accepts zero — for the one caller where a
 * quantity of exactly 0 is legitimate (a manual stock adjustment correcting
 * a product down to nothing), unlike a sale or production load, which must
 * always be strictly positive. Kept as a separate function rather than a
 * flag on validateQuantity so every existing caller's ">a0" contract stays
 * untouched.
 */
export function validateNonNegativeQuantity(
  raw: string,
  unit: UnitOfMeasure,
): QuantityValidationResult {
  const trimmed = raw.trim();
  if (trimmed === "" || !/^\d+(\.\d+)?$/.test(trimmed)) {
    return { valid: false, error: "NOT_A_NUMBER" };
  }
  if (/^0(\.0+)?$/.test(trimmed)) {
    return { valid: true, milliUnits: 0 };
  }
  return validateQuantity(raw, unit);
}

/**
 * RF-18: the unit of measure recorded on a stock movement or sale line must
 * always equal the product's fixed unit. There is no unit conversion in this
 * system — a mismatch is rejected outright, never coerced.
 */
export function unitsMatch(
  productUnit: UnitOfMeasure,
  movementUnit: UnitOfMeasure,
): boolean {
  return productUnit === movementUnit;
}

/** Converts integer milli-units back to a plain number, e.g. for display. */
export function milliUnitsToNumber(milliUnits: number): number {
  return milliUnits / 1000;
}

/** "42.500 kg" or "300 pc" — unit-aware quantity display. */
export function formatQuantity(milliUnits: number, unit: UnitOfMeasure): string {
  const value = milliUnitsToNumber(milliUnits);
  if (unit === "PIECE") {
    return `${value} pc`;
  }
  return `${value.toFixed(3)} kg`;
}
