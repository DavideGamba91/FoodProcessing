import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const css = readFileSync(resolve(__dirname, "../src/app/globals.css"), "utf8");

const BRAND = [
  "--color-brand-black",
  "--color-brand-red",
  "--color-brand-green",
  "--color-brand-sun-from",
  "--color-brand-sun-to",
];

/** Status tokens already present in the theme; brand must not collide with them. */
const STATUS = ["--color-danger", "--color-warn", "--color-success", "--color-accent"];

function valueOf(token: string): string {
  const match = css.match(new RegExp(`${token}\\s*:\\s*([^;]+);`));
  const value = match?.[1];
  if (value === undefined) throw new Error(`token ${token} not defined in globals.css`);
  return value.trim().toLowerCase();
}

describe("brand palette", () => {
  it("defines every brand token", () => {
    for (const token of BRAND) expect(() => valueOf(token)).not.toThrow();
  });

  it("shares no colour value with the status ramp", () => {
    const brandValues = BRAND.map(valueOf);
    const statusValues = STATUS.map(valueOf);
    expect(brandValues.filter((v) => statusValues.includes(v))).toEqual([]);
  });

  it("keeps the single tabular utility the money columns rely on", () => {
    const occurrences = css.match(/@utility tabular/g) ?? [];
    expect(occurrences).toHaveLength(1);
  });
});
