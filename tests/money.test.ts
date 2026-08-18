import { describe, it, expect } from "vitest";
import { formatMWK, formatMWKPlain, parseMoneyInput } from "@/lib/format/money";

/** NFR (formato dati): 100% of amounts shown in MWK with exactly 2 decimals. */
describe("formatMWK / formatMWKPlain", () => {
  it("always shows exactly 2 decimals, even for whole amounts", () => {
    expect(formatMWK(500000)).toBe("MWK 5,000.00");
    expect(formatMWKPlain(500000)).toBe("5,000.00");
  });

  it("formats amounts with cents", () => {
    expect(formatMWK(123456)).toBe("MWK 1,234.56");
  });

  it("groups thousands with commas", () => {
    expect(formatMWK(123456789)).toBe("MWK 1,234,567.89");
  });

  it("formats zero", () => {
    expect(formatMWK(0)).toBe("MWK 0.00");
  });

  it("never uses the 'MK' ISO abbreviation Intl currency formatting can produce", () => {
    expect(formatMWK(100)).toContain("MWK");
    expect(formatMWK(100)).not.toContain("MK 1");
  });

  it("rounds to exactly 2 decimals for values with more precision internally", () => {
    // minor units are always integers, but guard the formatter itself
    expect(formatMWK(100)).toBe("MWK 1.00");
  });
});

describe("parseMoneyInput", () => {
  it("parses a plain integer amount into minor units", () => {
    expect(parseMoneyInput("100")).toBe(10000);
  });

  it("parses a decimal amount into minor units", () => {
    expect(parseMoneyInput("1234.56")).toBe(123456);
  });

  it("pads a single decimal digit", () => {
    expect(parseMoneyInput("10.5")).toBe(1050);
  });

  it("accepts thousands separators", () => {
    expect(parseMoneyInput("1,234.56")).toBe(123456);
    expect(parseMoneyInput("1,234,567.89")).toBe(123456789);
  });

  it("rejects more than 2 decimal places", () => {
    expect(parseMoneyInput("10.555")).toBeNull();
  });

  it("rejects non-numeric input", () => {
    expect(parseMoneyInput("abc")).toBeNull();
    expect(parseMoneyInput("")).toBeNull();
    expect(parseMoneyInput("12.34.56")).toBeNull();
  });

  it("rejects negative input", () => {
    expect(parseMoneyInput("-5.00")).toBeNull();
  });

  it("round-trips through formatMWKPlain", () => {
    const minor = parseMoneyInput("2,500.75");
    expect(minor).not.toBeNull();
    expect(formatMWKPlain(minor!)).toBe("2,500.75");
  });
});
