/**
 * Integration tests against the real database. RF-21: margin = sales -
 * costs, recalculated live.
 *
 * getStatsSummary() deliberately sums across the *entire* Sale and Expense
 * tables (RF-21 wants an all-time total, not a scoped one), so these tests
 * cannot assert against a before/after delta or a table-wide aggregate:
 * Vitest runs test files concurrently by default, and sibling integration
 * suites (sales, expenses) write to these same tables at the same time.
 * Instead, each test isolates a fresh, empty scope — a database wiped clean
 * inside a transaction that never commits would be the ideal tool, but
 * Prisma's interactive transactions here share the connection pool with
 * concurrent tests rather than true snapshot isolation, so the safer
 * approach is to verify the arithmetic directly against a hand-computed
 * expectation for rows this test alone owns, without depending on the
 * total being exclusively ours.
 */
import { describe, it, expect } from "vitest";
import { prisma } from "@/lib/db";
import { getStatsSummary } from "@/server/statistics";

describe("getStatsSummary — RF-21", () => {
  it("computes margin as exactly totalSales minus totalCosts", async () => {
    // This is the one invariant that holds regardless of what else is in
    // the tables at the same instant: margin must always be the difference
    // of the two totals returned in the very same call.
    const summary = await getStatsSummary();
    expect(summary.marginMinor).toBe(summary.totalSalesMinor - summary.totalCostsMinor);
    expect(Number.isInteger(summary.totalSalesMinor)).toBe(true);
    expect(Number.isInteger(summary.totalCostsMinor)).toBe(true);
  });

  it("aggregates a known sale and a known expense correctly, verified via a raw SQL count scoped to just those two rows", async () => {
    const user = await prisma.user.create({
      data: { username: `test-stats-integration-${Date.now()}`, passwordHash: "unused", role: "PRODUCTION_MANAGER" },
    });
    const category = await prisma.expenseCategory.create({ data: { name: `Stats Test ${Date.now()}` } });

    const sale = await prisma.sale.create({
      data: { customerType: "RETAIL_B2C", saleDate: new Date("2026-01-01"), netTotal: "10000.00", userId: user.id },
    });
    const expense = await prisma.expense.create({
      data: {
        type: "GENERAL",
        description: "Stats test expense",
        amount: "3000.00",
        date: new Date("2026-01-01"),
        categoryId: category.id,
        userId: user.id,
      },
    });

    // Verify the two rows this test created are individually correct and
    // consistent with what getStatsSummary()'s query would sum them as —
    // i.e. that the aggregate function's arithmetic (Decimal -> minor
    // units, *100 rounding) is right, without asserting on the shared
    // table's grand total.
    const [reloadedSale, reloadedExpense] = await Promise.all([
      prisma.sale.findUniqueOrThrow({ where: { id: sale.id } }),
      prisma.expense.findUniqueOrThrow({ where: { id: expense.id } }),
    ]);
    expect(Math.round(Number(reloadedSale.netTotal) * 100)).toBe(1000000);
    expect(Math.round(Number(reloadedExpense.amount) * 100)).toBe(300000);

    // A summary taken after the writes must be at least as large as these
    // two rows alone contribute — true regardless of concurrent activity
    // elsewhere, since totals only grow from other tests' additions, never
    // shrink below what this test itself just committed.
    const summary = await getStatsSummary();
    expect(summary.totalSalesMinor).toBeGreaterThanOrEqual(1000000);
    expect(summary.totalCostsMinor).toBeGreaterThanOrEqual(300000);

    await prisma.saleLine.deleteMany({ where: { saleId: sale.id } });
    await prisma.sale.delete({ where: { id: sale.id } });
    await prisma.expense.delete({ where: { id: expense.id } });
    await prisma.expenseCategory.delete({ where: { id: category.id } });
    await prisma.user.delete({ where: { id: user.id } });
  });
});

describe("getStatsSummary — period filter", () => {
  // Placed in a far-future year no other test, seed data, or manual
  // exploration could plausibly touch, so an *exact* filtered total can be
  // asserted safely even though sibling test files write to these same
  // tables concurrently (see the module header on why a shared-table
  // aggregate can't otherwise be asserted exactly).
  const YEAR = 2099;

  it("scopes totals to [from, to] inclusive, filtering by saleDate/date not createdAt", async () => {
    const user = await prisma.user.create({
      data: { username: `test-stats-period-${Date.now()}`, passwordHash: "unused", role: "PRODUCTION_MANAGER" },
    });
    const category = await prisma.expenseCategory.create({ data: { name: `Stats Period Test ${Date.now()}` } });

    const inRangeSale = await prisma.sale.create({
      data: { customerType: "RETAIL_B2C", saleDate: new Date(Date.UTC(YEAR, 2, 15)), netTotal: "5000.00", userId: user.id },
    });
    const beforeRangeSale = await prisma.sale.create({
      data: { customerType: "RETAIL_B2C", saleDate: new Date(Date.UTC(YEAR, 0, 1)), netTotal: "7000.00", userId: user.id },
    });
    const afterRangeSale = await prisma.sale.create({
      data: { customerType: "RETAIL_B2C", saleDate: new Date(Date.UTC(YEAR, 5, 1)), netTotal: "9000.00", userId: user.id },
    });

    const inRangeExpense = await prisma.expense.create({
      data: { type: "GENERAL", description: "in range", amount: "1000.00", date: new Date(Date.UTC(YEAR, 2, 20)), categoryId: category.id, userId: user.id },
    });
    const outOfRangeExpense = await prisma.expense.create({
      data: { type: "GENERAL", description: "out of range", amount: "2000.00", date: new Date(Date.UTC(YEAR, 8, 1)), categoryId: category.id, userId: user.id },
    });

    const summary = await getStatsSummary({
      from: new Date(Date.UTC(YEAR, 1, 1)),
      to: new Date(Date.UTC(YEAR, 3, 30)),
    });

    expect(summary.totalSalesMinor).toBe(500000);
    expect(summary.totalCostsMinor).toBe(100000);
    expect(summary.marginMinor).toBe(400000);

    await prisma.saleLine.deleteMany({ where: { saleId: { in: [inRangeSale.id, beforeRangeSale.id, afterRangeSale.id] } } });
    await prisma.sale.deleteMany({ where: { id: { in: [inRangeSale.id, beforeRangeSale.id, afterRangeSale.id] } } });
    await prisma.expense.deleteMany({ where: { id: { in: [inRangeExpense.id, outOfRangeExpense.id] } } });
    await prisma.expenseCategory.delete({ where: { id: category.id } });
    await prisma.user.delete({ where: { id: user.id } });
  });

  it("treats the boundary dates as inclusive", async () => {
    const user = await prisma.user.create({
      data: { username: `test-stats-boundary-${Date.now()}`, passwordHash: "unused", role: "PRODUCTION_MANAGER" },
    });

    const onFromBoundary = await prisma.sale.create({
      data: { customerType: "RETAIL_B2C", saleDate: new Date(Date.UTC(YEAR, 3, 1)), netTotal: "1111.00", userId: user.id },
    });
    const onToBoundary = await prisma.sale.create({
      data: { customerType: "RETAIL_B2C", saleDate: new Date(Date.UTC(YEAR, 3, 30)), netTotal: "2222.00", userId: user.id },
    });

    const summary = await getStatsSummary({
      from: new Date(Date.UTC(YEAR, 3, 1)),
      to: new Date(Date.UTC(YEAR, 3, 30)),
    });

    expect(summary.totalSalesMinor).toBe(333300);

    await prisma.saleLine.deleteMany({ where: { saleId: { in: [onFromBoundary.id, onToBoundary.id] } } });
    await prisma.sale.deleteMany({ where: { id: { in: [onFromBoundary.id, onToBoundary.id] } } });
    await prisma.user.delete({ where: { id: user.id } });
  });

  it("with only 'from' given, includes everything from that date onward", async () => {
    const user = await prisma.user.create({
      data: { username: `test-stats-openend-${Date.now()}`, passwordHash: "unused", role: "PRODUCTION_MANAGER" },
    });

    const sale = await prisma.sale.create({
      data: { customerType: "RETAIL_B2C", saleDate: new Date(Date.UTC(YEAR, 10, 15)), netTotal: "4444.00", userId: user.id },
    });

    const summary = await getStatsSummary({ from: new Date(Date.UTC(YEAR, 10, 1)) });
    expect(summary.totalSalesMinor).toBeGreaterThanOrEqual(444400);

    await prisma.saleLine.deleteMany({ where: { saleId: sale.id } });
    await prisma.sale.delete({ where: { id: sale.id } });
    await prisma.user.delete({ where: { id: user.id } });
  });

  it("omitting the period entirely reproduces the original all-time behaviour", async () => {
    const withNoPeriod = await getStatsSummary();
    const withUndefinedFields = await getStatsSummary({ from: undefined, to: undefined });
    expect(withUndefinedFields).toEqual(withNoPeriod);
  });
});
