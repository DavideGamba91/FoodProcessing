import "server-only";
import { prisma } from "@/lib/db";
import type { CustomerType, Prisma } from "@prisma/client";

export interface StatsSummary {
  totalSalesMinor: number;
  totalCostsMinor: number;
  marginMinor: number;
}

export interface StatsPeriod {
  /** Inclusive lower bound, UTC midnight. Omit for an open start (all-time). */
  from?: Date | undefined;
  /** Inclusive upper bound, UTC midnight. Omit for an open end (up to now). */
  to?: Date | undefined;
  /**
   * Restricts sales to one customer category. Expenses have no notion of
   * customer type, so this only narrows totalSalesMinor (and, downstream,
   * marginMinor) — totalCostsMinor is always the full, unfiltered expense
   * total for the period.
   */
  customerType?: CustomerType | undefined;
}

export interface CustomerSalesRow {
  /** Null for the collapsed Retail/B2C row — every retail sale has customerId null (RF-14). */
  customerId: string | null;
  customerName: string;
  totalSalesMinor: number;
}

export interface ProductSalesRow {
  productId: string;
  productName: string;
  unit: "KG" | "PIECE";
  /** Integer milli-units, matching the quantity precision Decimal(12,3) stores. Feed to formatQuantity(). */
  totalQuantityMilliUnits: number;
}

export interface ExpenseCategoryRow {
  categoryId: string;
  categoryName: string;
  totalAmountMinor: number;
}

/**
 * RF-21: margin = total sales - total costs (including salaries and
 * indirect expenses), recalculated on every request from current data —
 * there is no cached/stored total to go stale. Amounts are summed as
 * Prisma Decimal (exact base-10 arithmetic, unlike IEEE-754 doubles) and
 * only converted to integer minor units at the very end, for the same
 * reason lib/sales/calc.ts avoids floating point.
 *
 * The SDD's own /api/stats/summary takes no parameters (an all-time total),
 * but a period filter is a documented, requested extension: `period` is
 * optional and omitting it entirely reproduces the original all-time
 * behaviour exactly. When given, sales are filtered by Sale.saleDate and
 * costs by Expense.date — the business-meaningful date on each record,
 * not when it was saved — so "sales and costs in Q1" means what a CEO
 * reading the report would expect it to mean.
 *
 * customerType is a further, independent narrowing of the sales side only:
 * expenses carry no customer category, so filtering by B2B/B2C changes
 * totalSalesMinor (and marginMinor with it) but never totalCostsMinor.
 */
export async function getStatsSummary(period?: StatsPeriod): Promise<StatsSummary> {
  const dateFilter: Prisma.DateTimeFilter | undefined =
    period?.from || period?.to
      ? {
          ...(period.from ? { gte: period.from } : {}),
          ...(period.to ? { lte: period.to } : {}),
        }
      : undefined;

  const [salesTotal, expensesTotal] = await Promise.all([
    prisma.sale.aggregate({
      _sum: { netTotal: true },
      where: {
        ...(dateFilter ? { saleDate: dateFilter } : {}),
        ...(period?.customerType ? { customerType: period.customerType } : {}),
      },
    }),
    prisma.expense.aggregate({
      _sum: { amount: true },
      ...(dateFilter ? { where: { date: dateFilter } } : {}),
    }),
  ]);

  const totalSalesMinor = Math.round(Number(salesTotal._sum.netTotal ?? 0) * 100);
  const totalCostsMinor = Math.round(Number(expensesTotal._sum.amount ?? 0) * 100);

  return {
    totalSalesMinor,
    totalCostsMinor,
    marginMinor: totalSalesMinor - totalCostsMinor,
  };
}

/**
 * Sales grouped by customer, sorted by total descending. Retail/B2C sales
 * carry no customerId (RF-14), so every one of them collapses into a single
 * synthetic "Retail / B2C" row rather than being dropped or listed one row
 * per (nonexistent) customer.
 */
export async function getSalesByCustomer(period?: StatsPeriod): Promise<CustomerSalesRow[]> {
  const dateFilter: Prisma.DateTimeFilter | undefined =
    period?.from || period?.to
      ? {
          ...(period.from ? { gte: period.from } : {}),
          ...(period.to ? { lte: period.to } : {}),
        }
      : undefined;

  const where: Prisma.SaleWhereInput = {
    ...(dateFilter ? { saleDate: dateFilter } : {}),
    ...(period?.customerType ? { customerType: period.customerType } : {}),
  };

  const [grouped, customers] = await Promise.all([
    prisma.sale.groupBy({
      by: ["customerId"],
      where,
      _sum: { netTotal: true },
    }),
    prisma.customer.findMany({ select: { id: true, name: true } }),
  ]);

  const nameById = new Map(customers.map((c) => [c.id, c.name]));

  const rows: CustomerSalesRow[] = [];
  let retailTotalMinor = 0;
  for (const g of grouped) {
    const totalMinor = Math.round(Number(g._sum.netTotal ?? 0) * 100);
    if (g.customerId === null) {
      retailTotalMinor += totalMinor;
      continue;
    }
    rows.push({
      customerId: g.customerId,
      customerName: nameById.get(g.customerId) ?? "Unknown customer",
      totalSalesMinor: totalMinor,
    });
  }
  if (retailTotalMinor > 0) {
    rows.push({ customerId: null, customerName: "Retail / B2C", totalSalesMinor: retailTotalMinor });
  }

  return rows.sort((a, b) => b.totalSalesMinor - a.totalSalesMinor);
}

/**
 * Units sold grouped by product, sorted by quantity descending. Each
 * product keeps its own unit (KG or PIECE per Product.unit) rather than
 * being combined across products, since a cross-unit total (e.g. kg + pc)
 * would not be a meaningful number.
 */
export async function getSalesByProduct(period?: StatsPeriod): Promise<ProductSalesRow[]> {
  const dateFilter: Prisma.DateTimeFilter | undefined =
    period?.from || period?.to
      ? {
          ...(period.from ? { gte: period.from } : {}),
          ...(period.to ? { lte: period.to } : {}),
        }
      : undefined;

  const grouped = await prisma.saleLine.groupBy({
    by: ["productId"],
    where: {
      sale: {
        ...(dateFilter ? { saleDate: dateFilter } : {}),
        ...(period?.customerType ? { customerType: period.customerType } : {}),
      },
    },
    _sum: { quantity: true },
  });

  if (grouped.length === 0) return [];

  const products = await prisma.product.findMany({
    where: { id: { in: grouped.map((g) => g.productId) } },
    select: { id: true, name: true, unit: true },
  });
  const productById = new Map(products.map((p) => [p.id, p]));

  const rows: ProductSalesRow[] = grouped.map((g) => {
    const product = productById.get(g.productId);
    return {
      productId: g.productId,
      productName: product?.name ?? "Unknown product",
      unit: product?.unit ?? "KG",
      totalQuantityMilliUnits: Math.round(Number(g._sum.quantity ?? 0) * 1000),
    };
  });

  return rows.sort((a, b) => b.totalQuantityMilliUnits - a.totalQuantityMilliUnits);
}

/**
 * Expenses grouped by ExpenseCategory (the admin-managed category table,
 * not the coarser GENERAL/SALARY type), sorted by total descending. Not
 * affected by the customerType filter — expenses carry no customer
 * category, so this only takes a date range.
 */
export async function getExpensesByCategory(period?: {
  from?: Date | undefined;
  to?: Date | undefined;
}): Promise<ExpenseCategoryRow[]> {
  const dateFilter: Prisma.DateTimeFilter | undefined =
    period?.from || period?.to
      ? {
          ...(period.from ? { gte: period.from } : {}),
          ...(period.to ? { lte: period.to } : {}),
        }
      : undefined;

  const grouped = await prisma.expense.groupBy({
    by: ["categoryId"],
    ...(dateFilter ? { where: { date: dateFilter } } : {}),
    _sum: { amount: true },
  });

  if (grouped.length === 0) return [];

  const categories = await prisma.expenseCategory.findMany({
    where: { id: { in: grouped.map((g) => g.categoryId) } },
    select: { id: true, name: true },
  });
  const nameById = new Map(categories.map((c) => [c.id, c.name]));

  const rows: ExpenseCategoryRow[] = grouped.map((g) => ({
    categoryId: g.categoryId,
    categoryName: nameById.get(g.categoryId) ?? "Unknown category",
    totalAmountMinor: Math.round(Number(g._sum.amount ?? 0) * 100),
  }));

  return rows.sort((a, b) => b.totalAmountMinor - a.totalAmountMinor);
}
