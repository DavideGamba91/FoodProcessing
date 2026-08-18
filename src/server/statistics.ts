import "server-only";
import { prisma } from "@/lib/db";
import type { Prisma } from "@prisma/client";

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
      ...(dateFilter ? { where: { saleDate: dateFilter } } : {}),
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
