import { describe, it, expect } from "vitest";
import {
  validateQuantity,
  validateNonNegativeQuantity,
  unitsMatch,
  milliUnitsToNumber,
  formatQuantity,
} from "@/lib/validation/quantity";

/** RF-08: PIECE quantities always integer; KG quantities up to 3 decimals. */
describe("validateQuantity — PIECE", () => {
  it("accepts a whole number", () => {
    const result = validateQuantity("300", "PIECE");
    expect(result.valid).toBe(true);
    expect(result.milliUnits).toBe(300000);
  });

  it("rejects any decimal value, however small", () => {
    expect(validateQuantity("300.1", "PIECE").valid).toBe(false);
    expect(validateQuantity("300.1", "PIECE").error).toBe("PIECE_MUST_BE_INTEGER");
    expect(validateQuantity("1.001", "PIECE").valid).toBe(false);
  });

  it("rejects zero and negative values", () => {
    expect(validateQuantity("0", "PIECE").error).toBe("NOT_POSITIVE");
  });

  it("rejects non-numeric input", () => {
    expect(validateQuantity("abc", "PIECE").error).toBe("NOT_A_NUMBER");
    expect(validateQuantity("", "PIECE").error).toBe("NOT_A_NUMBER");
    expect(validateQuantity("-5", "PIECE").error).toBe("NOT_A_NUMBER");
  });
});

describe("validateQuantity — KG", () => {
  it("accepts a whole number", () => {
    const result = validateQuantity("40", "KG");
    expect(result.valid).toBe(true);
    expect(result.milliUnits).toBe(40000);
  });

  it("accepts up to 3 decimal places", () => {
    expect(validateQuantity("40.5", "KG").milliUnits).toBe(40500);
    expect(validateQuantity("40.25", "KG").milliUnits).toBe(40250);
    expect(validateQuantity("40.123", "KG").milliUnits).toBe(40123);
  });

  it("rejects more than 3 decimal places", () => {
    const result = validateQuantity("40.1234", "KG");
    expect(result.valid).toBe(false);
    expect(result.error).toBe("KG_TOO_MANY_DECIMALS");
  });

  it("rejects zero", () => {
    expect(validateQuantity("0", "KG").error).toBe("NOT_POSITIVE");
    expect(validateQuantity("0.000", "KG").error).toBe("NOT_POSITIVE");
  });

  it("rejects non-numeric input", () => {
    expect(validateQuantity("abc", "KG").error).toBe("NOT_A_NUMBER");
  });
});

describe("unitsMatch (RF-18)", () => {
  it("matches identical units", () => {
    expect(unitsMatch("KG", "KG")).toBe(true);
    expect(unitsMatch("PIECE", "PIECE")).toBe(true);
  });

  it("rejects a unit mismatch, with no conversion attempted", () => {
    expect(unitsMatch("KG", "PIECE")).toBe(false);
    expect(unitsMatch("PIECE", "KG")).toBe(false);
  });
});

describe("milliUnitsToNumber / formatQuantity", () => {
  it("converts milli-units back to a plain number", () => {
    expect(milliUnitsToNumber(40500)).toBe(40.5);
    expect(milliUnitsToNumber(300000)).toBe(300);
  });

  it("formats KG with 3 decimals and a kg suffix", () => {
    expect(formatQuantity(40500, "KG")).toBe("40.500 kg");
  });

  it("formats PIECE as a plain integer with a pc suffix", () => {
    expect(formatQuantity(300000, "PIECE")).toBe("300 pc");
  });
});

describe("validateNonNegativeQuantity — stock adjustment (requested extension)", () => {
  it("accepts exactly 0, unlike validateQuantity", () => {
    expect(validateQuantity("0", "KG").valid).toBe(false);
    const result = validateNonNegativeQuantity("0", "KG");
    expect(result.valid).toBe(true);
    expect(result.milliUnits).toBe(0);
  });

  it("accepts 0.000 as zero for KG", () => {
    const result = validateNonNegativeQuantity("0.000", "KG");
    expect(result.valid).toBe(true);
    expect(result.milliUnits).toBe(0);
  });

  it("still enforces the unit precision rule for positive values", () => {
    expect(validateNonNegativeQuantity("40.1234", "KG").valid).toBe(false);
    expect(validateNonNegativeQuantity("300.1", "PIECE").valid).toBe(false);
    expect(validateNonNegativeQuantity("40.500", "KG").milliUnits).toBe(40500);
  });

  it("still rejects non-numeric and negative input", () => {
    expect(validateNonNegativeQuantity("abc", "KG").error).toBe("NOT_A_NUMBER");
    expect(validateNonNegativeQuantity("-5", "KG").error).toBe("NOT_A_NUMBER");
  });
});
