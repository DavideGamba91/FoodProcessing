import { describe, it, expect } from "vitest";
import {
  parseIsoDateStrict,
  formatDate,
  formatDateTime,
  toDateInputValue,
} from "@/lib/format/date";

/** RF-10: non-calendar dates rejected in 100% of tests; valid dates shown dd/mm/yyyy. */
describe("parseIsoDateStrict", () => {
  it("accepts a valid date", () => {
    const d = parseIsoDateStrict("2026-03-15");
    expect(d).not.toBeNull();
    expect(d!.getUTCFullYear()).toBe(2026);
    expect(d!.getUTCMonth()).toBe(2); // 0-indexed: March
    expect(d!.getUTCDate()).toBe(15);
  });

  it("rejects 31 February — the canonical non-calendar date", () => {
    expect(parseIsoDateStrict("2026-02-31")).toBeNull();
  });

  it("rejects 31 April (April has 30 days)", () => {
    expect(parseIsoDateStrict("2026-04-31")).toBeNull();
  });

  it("rejects 29 February on a non-leap year", () => {
    expect(parseIsoDateStrict("2026-02-29")).toBeNull(); // 2026 is not a leap year
  });

  it("accepts 29 February on a leap year", () => {
    expect(parseIsoDateStrict("2024-02-29")).not.toBeNull();
  });

  it("rejects month 00 and month 13", () => {
    expect(parseIsoDateStrict("2026-00-10")).toBeNull();
    expect(parseIsoDateStrict("2026-13-10")).toBeNull();
  });

  it("rejects day 00", () => {
    expect(parseIsoDateStrict("2026-05-00")).toBeNull();
  });

  it("rejects malformed strings", () => {
    expect(parseIsoDateStrict("")).toBeNull();
    expect(parseIsoDateStrict("15/03/2026")).toBeNull();
    expect(parseIsoDateStrict("2026-3-15")).toBeNull();
    expect(parseIsoDateStrict("not-a-date")).toBeNull();
  });

  it("constructs at UTC midnight regardless of host timezone", () => {
    const d = parseIsoDateStrict("2026-08-17")!;
    expect(d.getUTCHours()).toBe(0);
    expect(d.getUTCMinutes()).toBe(0);
    expect(d.toISOString()).toBe("2026-08-17T00:00:00.000Z");
  });
});

describe("formatDate", () => {
  it("formats as dd/mm/yyyy regardless of Intl locale conventions", () => {
    const d = new Date(Date.UTC(2026, 2, 5)); // 5 March 2026
    expect(formatDate(d)).toBe("05/03/2026");
  });

  it("pads single-digit day and month", () => {
    const d = new Date(Date.UTC(2026, 0, 1)); // 1 January 2026
    expect(formatDate(d)).toBe("01/01/2026");
  });

  it("handles the end of the year correctly", () => {
    const d = new Date(Date.UTC(2026, 11, 31));
    expect(formatDate(d)).toBe("31/12/2026");
  });
});

describe("formatDateTime", () => {
  it("appends HH:mm after the dd/mm/yyyy date", () => {
    const d = new Date(Date.UTC(2026, 7, 17, 9, 5));
    expect(formatDateTime(d)).toBe("17/08/2026 09:05");
  });
});

describe("toDateInputValue", () => {
  it("round-trips through parseIsoDateStrict", () => {
    const original = parseIsoDateStrict("2026-08-17")!;
    const wireValue = toDateInputValue(original);
    expect(wireValue).toBe("2026-08-17");
    const reparsed = parseIsoDateStrict(wireValue)!;
    expect(reparsed.getTime()).toBe(original.getTime());
  });
});
