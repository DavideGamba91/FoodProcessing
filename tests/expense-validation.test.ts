import { describe, it, expect } from "vitest";
import { expenseSchema, formatPeriodRef } from "@/lib/validation/expense";

/** RF-19: a general expense needs description+amount+date+category; a salary needs employee+amount+period. */
describe("expenseSchema — GENERAL", () => {
  const valid = {
    type: "GENERAL" as const,
    date: "2026-06-01",
    categoryId: "cat-1",
    amount: "1500.00",
    description: "Diesel for the generator",
  };

  it("accepts a fully populated general expense", () => {
    expect(expenseSchema.safeParse(valid).success).toBe(true);
  });

  it("rejects a missing description", () => {
    const result = expenseSchema.safeParse({ ...valid, description: "" });
    expect(result.success).toBe(false);
  });

  it("rejects a missing category", () => {
    const result = expenseSchema.safeParse({ ...valid, categoryId: "" });
    expect(result.success).toBe(false);
  });

  it("rejects a non-calendar date", () => {
    const result = expenseSchema.safeParse({ ...valid, date: "2026-02-31" });
    expect(result.success).toBe(false);
  });

  it("rejects a zero or negative amount", () => {
    expect(expenseSchema.safeParse({ ...valid, amount: "0" }).success).toBe(false);
    expect(expenseSchema.safeParse({ ...valid, amount: "-5.00" }).success).toBe(false);
  });
});

describe("expenseSchema — SALARY", () => {
  const valid = {
    type: "SALARY" as const,
    date: "2026-06-01",
    amount: "250000.00",
    employeeName: "Grace Banda",
    periodRef: "2026-06",
  };

  it("accepts a salary with no categoryId — it defaults server-side", () => {
    expect(expenseSchema.safeParse(valid).success).toBe(true);
  });

  it("rejects a missing employee name", () => {
    expect(expenseSchema.safeParse({ ...valid, employeeName: "" }).success).toBe(false);
  });

  it("rejects a malformed period", () => {
    expect(expenseSchema.safeParse({ ...valid, periodRef: "06-2026" }).success).toBe(false);
    expect(expenseSchema.safeParse({ ...valid, periodRef: "2026-13" }).success).toBe(false);
    expect(expenseSchema.safeParse({ ...valid, periodRef: "" }).success).toBe(false);
  });

  it("still requires date and amount even though category is optional", () => {
    expect(expenseSchema.safeParse({ ...valid, date: "" }).success).toBe(false);
    expect(expenseSchema.safeParse({ ...valid, amount: "" }).success).toBe(false);
  });
});

describe("formatPeriodRef", () => {
  it("converts yyyy-mm to mm/yyyy", () => {
    expect(formatPeriodRef("2026-06")).toBe("06/2026");
  });

  it("preserves leading zeros in the month", () => {
    expect(formatPeriodRef("2026-01")).toBe("01/2026");
  });
});
