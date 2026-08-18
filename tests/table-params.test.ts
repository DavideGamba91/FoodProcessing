import { describe, it, expect } from "vitest";
import { parseSort, buildHref, toggleDir, parseDateParam } from "@/lib/table-params";

const ALLOWED = ["name", "unit"] as const;
const FALLBACK = { key: "name", dir: "asc" } as const;

describe("parseSort", () => {
  it("accepts an allowed key and direction", () => {
    expect(parseSort({ sort: "unit", dir: "desc" }, ALLOWED, FALLBACK)).toEqual({
      key: "unit",
      dir: "desc",
    });
  });

  it("falls back when the key is not in the allowlist", () => {
    expect(parseSort({ sort: "password", dir: "asc" }, ALLOWED, FALLBACK)).toEqual(FALLBACK);
  });

  it("falls back when the direction is nonsense", () => {
    expect(parseSort({ sort: "unit", dir: "sideways" }, ALLOWED, FALLBACK)).toEqual({
      key: "unit",
      dir: "asc",
    });
  });

  it("falls back when nothing is supplied", () => {
    expect(parseSort({}, ALLOWED, FALLBACK)).toEqual(FALLBACK);
  });

  it("never returns a key outside the allowlist, however hostile the input", () => {
    const hostile = parseSort({ sort: "'; drop table users; --" }, ALLOWED, FALLBACK);
    expect(ALLOWED).toContain(hostile.key);
  });
});

describe("buildHref", () => {
  it("returns the bare path when every param is empty", () => {
    expect(buildHref("/sales", { page: undefined, sort: undefined })).toBe("/sales");
  });

  it("keeps only the params that have values", () => {
    expect(buildHref("/sales", { sort: "date", dir: "desc", page: undefined })).toBe(
      "/sales?sort=date&dir=desc",
    );
  });

  it("encodes values so a filter term cannot break the URL", () => {
    expect(buildHref("/customers", { q: "Sons & Co" })).toBe("/customers?q=Sons+%26+Co");
  });

  it("drops empty strings, so a cleared filter leaves no trace", () => {
    expect(buildHref("/customers", { q: "" })).toBe("/customers");
  });

  it("accepts numbers, which is what the page param is", () => {
    expect(buildHref("/sales", { page: 3 })).toBe("/sales?page=3");
  });
});

describe("toggleDir", () => {
  it("flips the direction", () => {
    expect(toggleDir("asc")).toBe("desc");
    expect(toggleDir("desc")).toBe("asc");
  });
});

describe("parseDateParam", () => {
  it("accepts an ISO date", () => {
    expect(parseDateParam("2026-03-15")?.toISOString()).toBe("2026-03-15T00:00:00.000Z");
  });

  it("rejects a non-calendar date rather than rolling it forward", () => {
    expect(parseDateParam("2026-02-31")).toBeUndefined();
  });

  it("ignores empty and malformed input", () => {
    expect(parseDateParam("")).toBeUndefined();
    expect(parseDateParam(undefined)).toBeUndefined();
    expect(parseDateParam("last tuesday")).toBeUndefined();
  });
});
