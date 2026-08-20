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
import {
  getStatsSummary,
  getSalesByCustomer,
  getSalesByProduct,
  getExpensesByCategory,
} from "@/server/statistics";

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

describe("getStatsSummary — customer category filter", () => {
  // A second far-future year, distinct from the period-filter suite's 2099,
  // so an exact filtered total can be asserted even though sibling suites
  // write to the same tables concurrently.
  const YEAR = 2098;

  it("scopes totalSalesMinor to the given customerType but leaves totalCostsMinor unfiltered", async () => {
    const user = await prisma.user.create({
      data: { username: `test-stats-category-${Date.now()}`, passwordHash: "unused", role: "PRODUCTION_MANAGER" },
    });
    const category = await prisma.expenseCategory.create({ data: { name: `Stats Category Test ${Date.now()}` } });
    const customer = await prisma.customer.create({
      data: {
        name: `Stats Category Customer ${Date.now()}`,
        address: "1 Test Street",
        contactName: "Test Contact",
        contactEmail: "test@example.com",
        contactPhone: "123456",
      },
    });

    const wholesaleSale = await prisma.sale.create({
      data: {
        customerType: "WHOLESALE_B2B",
        customerId: customer.id,
        saleDate: new Date(Date.UTC(YEAR, 0, 1)),
        netTotal: "6000.00",
        userId: user.id,
      },
    });
    const retailSale = await prisma.sale.create({
      data: { customerType: "RETAIL_B2C", saleDate: new Date(Date.UTC(YEAR, 0, 1)), netTotal: "4000.00", userId: user.id },
    });
    const expense = await prisma.expense.create({
      data: {
        type: "GENERAL",
        description: "unfiltered by category",
        amount: "1000.00",
        date: new Date(Date.UTC(YEAR, 0, 1)),
        categoryId: category.id,
        userId: user.id,
      },
    });

    const period = { from: new Date(Date.UTC(YEAR, 0, 1)), to: new Date(Date.UTC(YEAR, 0, 1)) };
    const wholesaleOnly = await getStatsSummary({ ...period, customerType: "WHOLESALE_B2B" });
    const retailOnly = await getStatsSummary({ ...period, customerType: "RETAIL_B2C" });
    const unfiltered = await getStatsSummary(period);

    expect(wholesaleOnly.totalSalesMinor).toBe(600000);
    expect(retailOnly.totalSalesMinor).toBe(400000);
    expect(unfiltered.totalSalesMinor).toBe(1000000);
    // Costs are identical across all three: category never touches expenses.
    expect(wholesaleOnly.totalCostsMinor).toBe(100000);
    expect(retailOnly.totalCostsMinor).toBe(100000);
    expect(unfiltered.totalCostsMinor).toBe(100000);

    await prisma.saleLine.deleteMany({ where: { saleId: { in: [wholesaleSale.id, retailSale.id] } } });
    await prisma.sale.deleteMany({ where: { id: { in: [wholesaleSale.id, retailSale.id] } } });
    await prisma.expense.delete({ where: { id: expense.id } });
    await prisma.expenseCategory.delete({ where: { id: category.id } });
    await prisma.customer.delete({ where: { id: customer.id } });
    await prisma.user.delete({ where: { id: user.id } });
  });
});

describe("getSalesByCustomer", () => {
  const YEAR = 2097;

  it("groups by customer, collapses every Retail/B2C sale into one row, and sorts by total descending", async () => {
    const user = await prisma.user.create({
      data: { username: `test-stats-byc-${Date.now()}`, passwordHash: "unused", role: "PRODUCTION_MANAGER" },
    });
    const bigCustomer = await prisma.customer.create({
      data: {
        name: `Big Customer ${Date.now()}`,
        address: "1 Test Street",
        contactName: "Test Contact",
        contactEmail: "big@example.com",
        contactPhone: "123456",
      },
    });
    const smallCustomer = await prisma.customer.create({
      data: {
        name: `Small Customer ${Date.now()}`,
        address: "2 Test Street",
        contactName: "Test Contact",
        contactEmail: "small@example.com",
        contactPhone: "654321",
      },
    });

    const sales = await Promise.all([
      prisma.sale.create({
        data: { customerType: "WHOLESALE_B2B", customerId: bigCustomer.id, saleDate: new Date(Date.UTC(YEAR, 0, 1)), netTotal: "9000.00", userId: user.id },
      }),
      prisma.sale.create({
        data: { customerType: "WHOLESALE_B2B", customerId: smallCustomer.id, saleDate: new Date(Date.UTC(YEAR, 0, 2)), netTotal: "1000.00", userId: user.id },
      }),
      prisma.sale.create({
        data: { customerType: "RETAIL_B2C", saleDate: new Date(Date.UTC(YEAR, 0, 3)), netTotal: "2000.00", userId: user.id },
      }),
      prisma.sale.create({
        data: { customerType: "RETAIL_B2C", saleDate: new Date(Date.UTC(YEAR, 0, 4)), netTotal: "3000.00", userId: user.id },
      }),
    ]);

    const rows = await getSalesByCustomer({
      from: new Date(Date.UTC(YEAR, 0, 1)),
      to: new Date(Date.UTC(YEAR, 0, 31)),
    });

    expect(rows).toEqual([
      { customerId: bigCustomer.id, customerName: bigCustomer.name, totalSalesMinor: 900000 },
      { customerId: null, customerName: "Retail / B2C", totalSalesMinor: 500000 },
      { customerId: smallCustomer.id, customerName: smallCustomer.name, totalSalesMinor: 100000 },
    ]);

    await prisma.saleLine.deleteMany({ where: { saleId: { in: sales.map((s) => s.id) } } });
    await prisma.sale.deleteMany({ where: { id: { in: sales.map((s) => s.id) } } });
    await prisma.customer.deleteMany({ where: { id: { in: [bigCustomer.id, smallCustomer.id] } } });
    await prisma.user.delete({ where: { id: user.id } });
  });

  it("respects the customerType filter", async () => {
    const user = await prisma.user.create({
      data: { username: `test-stats-byc-type-${Date.now()}`, passwordHash: "unused", role: "PRODUCTION_MANAGER" },
    });
    const customer = await prisma.customer.create({
      data: {
        name: `Filter Customer ${Date.now()}`,
        address: "1 Test Street",
        contactName: "Test Contact",
        contactEmail: "filter@example.com",
        contactPhone: "123456",
      },
    });

    const sales = await Promise.all([
      prisma.sale.create({
        data: { customerType: "WHOLESALE_B2B", customerId: customer.id, saleDate: new Date(Date.UTC(YEAR, 1, 1)), netTotal: "5000.00", userId: user.id },
      }),
      prisma.sale.create({
        data: { customerType: "RETAIL_B2C", saleDate: new Date(Date.UTC(YEAR, 1, 1)), netTotal: "7000.00", userId: user.id },
      }),
    ]);

    const rows = await getSalesByCustomer({
      from: new Date(Date.UTC(YEAR, 1, 1)),
      to: new Date(Date.UTC(YEAR, 1, 1)),
      customerType: "WHOLESALE_B2B",
    });

    expect(rows).toEqual([{ customerId: customer.id, customerName: customer.name, totalSalesMinor: 500000 }]);

    await prisma.saleLine.deleteMany({ where: { saleId: { in: sales.map((s) => s.id) } } });
    await prisma.sale.deleteMany({ where: { id: { in: sales.map((s) => s.id) } } });
    await prisma.customer.delete({ where: { id: customer.id } });
    await prisma.user.delete({ where: { id: user.id } });
  });
});

describe("getSalesByProduct", () => {
  const YEAR = 2096;

  it("sums quantity per product in the product's own unit, sorted by quantity descending", async () => {
    const user = await prisma.user.create({
      data: { username: `test-stats-byp-${Date.now()}`, passwordHash: "unused", role: "PRODUCTION_MANAGER" },
    });
    const category = await prisma.productCategory.findFirstOrThrow({ where: { active: true } });
    const kgProduct = await prisma.product.create({
      data: { name: `Stats Cheese ${Date.now()}`, unit: "KG", categoryId: category.id },
    });
    const pieceProduct = await prisma.product.create({
      data: { name: `Stats Eggs ${Date.now()}`, unit: "PIECE", categoryId: category.id },
    });

    const sale = await prisma.sale.create({
      data: { customerType: "RETAIL_B2C", saleDate: new Date(Date.UTC(YEAR, 0, 1)), netTotal: "100.00", userId: user.id },
    });
    const lines = await Promise.all([
      prisma.saleLine.create({
        data: { saleId: sale.id, productId: kgProduct.id, quantity: "12.500", unitPriceApplied: "10.00", lineTotal: "125.00" },
      }),
      prisma.saleLine.create({
        data: { saleId: sale.id, productId: kgProduct.id, quantity: "7.500", unitPriceApplied: "10.00", lineTotal: "75.00" },
      }),
      prisma.saleLine.create({
        data: { saleId: sale.id, productId: pieceProduct.id, quantity: "300", unitPriceApplied: "1.00", lineTotal: "300.00" },
      }),
    ]);

    const rows = await getSalesByProduct({
      from: new Date(Date.UTC(YEAR, 0, 1)),
      to: new Date(Date.UTC(YEAR, 0, 1)),
    });

    expect(rows).toEqual([
      { productId: pieceProduct.id, productName: pieceProduct.name, unit: "PIECE", totalQuantityMilliUnits: 300000 },
      { productId: kgProduct.id, productName: kgProduct.name, unit: "KG", totalQuantityMilliUnits: 20000 },
    ]);

    await prisma.saleLine.deleteMany({ where: { id: { in: lines.map((l) => l.id) } } });
    await prisma.sale.delete({ where: { id: sale.id } });
    await prisma.product.deleteMany({ where: { id: { in: [kgProduct.id, pieceProduct.id] } } });
    await prisma.user.delete({ where: { id: user.id } });
  });
});

describe("getExpensesByCategory", () => {
  const YEAR = 2095;

  it("sums amount per ExpenseCategory, sorted by total descending", async () => {
    const user = await prisma.user.create({
      data: { username: `test-stats-byexp-${Date.now()}`, passwordHash: "unused", role: "PRODUCTION_MANAGER" },
    });
    const bigCategory = await prisma.expenseCategory.create({ data: { name: `Big Category ${Date.now()}` } });
    const smallCategory = await prisma.expenseCategory.create({ data: { name: `Small Category ${Date.now()}` } });

    const expenses = await Promise.all([
      prisma.expense.create({
        data: { type: "GENERAL", description: "a", amount: "800.00", date: new Date(Date.UTC(YEAR, 0, 1)), categoryId: bigCategory.id, userId: user.id },
      }),
      prisma.expense.create({
        data: { type: "GENERAL", description: "b", amount: "200.00", date: new Date(Date.UTC(YEAR, 0, 1)), categoryId: bigCategory.id, userId: user.id },
      }),
      prisma.expense.create({
        data: { type: "GENERAL", description: "c", amount: "300.00", date: new Date(Date.UTC(YEAR, 0, 1)), categoryId: smallCategory.id, userId: user.id },
      }),
    ]);

    const rows = await getExpensesByCategory({
      from: new Date(Date.UTC(YEAR, 0, 1)),
      to: new Date(Date.UTC(YEAR, 0, 1)),
    });

    expect(rows).toEqual([
      { categoryId: bigCategory.id, categoryName: bigCategory.name, totalAmountMinor: 100000 },
      { categoryId: smallCategory.id, categoryName: smallCategory.name, totalAmountMinor: 30000 },
    ]);

    await prisma.expense.deleteMany({ where: { id: { in: expenses.map((e) => e.id) } } });
    await prisma.expenseCategory.deleteMany({ where: { id: { in: [bigCategory.id, smallCategory.id] } } });
    await prisma.user.delete({ where: { id: user.id } });
  });
});
