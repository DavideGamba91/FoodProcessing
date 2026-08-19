import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(__dirname, "..");

/**
 * Phase 0 smoke tests. These assert the scaffold's structural decisions rather
 * than behaviour; the business-rule suites arrive in phase 1.
 */
describe("scaffold", () => {
  it("targets postgresql in the prisma schema", () => {
    const schema = readFileSync(join(root, "prisma", "schema.prisma"), "utf8");
    expect(schema).toMatch(/provider\s*=\s*"postgresql"/);
    // directUrl: Neon needs the unpooled endpoint for migrations (see schema.prisma).
    expect(schema).toMatch(/directUrl\s*=\s*env\("DIRECT_URL"\)/);
  });

  it("declares all 11 SDD entities", () => {
    const schema = readFileSync(join(root, "prisma", "schema.prisma"), "utf8");
    const models = [
      "User",
      "Product",
      "ListPrice",
      "Customer",
      "Sale",
      "SaleLine",
      "Stock",
      "StockMovement",
      "Expense",
      "ExpenseCategory",
      "AuditEntry",
    ];
    for (const m of models) {
      expect(schema, `model ${m} missing`).toMatch(new RegExp(`^model ${m} \\{`, "m"));
    }
  });

  it("constrains each product to one price per customer type (RF-02)", () => {
    const schema = readFileSync(join(root, "prisma", "schema.prisma"), "utf8");
    expect(schema).toContain("@@unique([productId, customerType])");
  });

  it("stores money with 2 decimals and quantities with 3 (NFR, RF-08)", () => {
    const schema = readFileSync(join(root, "prisma", "schema.prisma"), "utf8");
    expect(schema).toContain("@db.Decimal(14, 2)");
    expect(schema).toContain("@db.Decimal(12, 3)");
  });

  it("seeds the 6 expense categories in English (EN-US requirement)", () => {
    // Shared by prisma/seed.ts and prisma/seed-production.ts, so the grid and
    // the categories cannot drift between development and production.
    const seed = readFileSync(join(root, "prisma", "seed-data.ts"), "utf8");
    for (const name of [
      "Raw materials",
      "Packaging",
      "Salaries",
      "Utilities",
      "Maintenance",
      "Other",
    ]) {
      expect(seed, `category ${name} missing`).toContain(`"${name}"`);
    }
  });

  it("seeds one user per role so RF-23 can be exercised", () => {
    const seed = readFileSync(join(root, "prisma", "seed.ts"), "utf8");
    for (const role of [
      "CEO",
      "ADMINISTRATOR",
      "FINANCIAL_MANAGER",
      "PRODUCTION_MANAGER",
      "ITALY_SUPERVISOR",
    ]) {
      expect(seed, `role ${role} missing`).toContain(`Role.${role}`);
    }
  });
});
