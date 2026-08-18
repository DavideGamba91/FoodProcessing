import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { resolve, join } from "node:path";

const SRC = resolve(__dirname, "../src");
const ALLOWED = resolve(SRC, "components/ui/icons.ts");

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

describe("lucide-react imports", () => {
  it("appear only in the icons allowlist", () => {
    const offenders = walk(SRC)
      .filter((f) => /\.(ts|tsx)$/.test(f))
      .filter((f) => resolve(f) !== ALLOWED)
      .filter((f) => readFileSync(f, "utf8").includes("lucide-react"));
    expect(offenders).toEqual([]);
  });

  it("exports every icon the navigation and status system needs", async () => {
    const icons = await import("@/components/ui/icons");
    const required = [
      "IconPriceList",
      "IconCustomers",
      "IconSales",
      "IconStock",
      "IconExpenses",
      "IconStatistics",
      "IconAuditLog",
      "IconUsers",
      "IconBlock",
      "IconWarn",
      "IconSuccess",
      "IconInfo",
    ];
    for (const name of required) expect(icons).toHaveProperty(name);
  });
});
