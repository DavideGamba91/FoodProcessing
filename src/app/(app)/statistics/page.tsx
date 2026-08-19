import { requirePermission } from "@/lib/auth/guard";
import {
  getStatsSummary,
  getSalesByCustomer,
  getSalesByProduct,
  getExpensesByCategory,
  type CustomerSalesRow,
  type ProductSalesRow,
  type ExpenseCategoryRow,
  type StatsPeriod,
} from "@/server/statistics";
import { Money } from "@/components/ui/money";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { BlockingBanner } from "@/components/ui/blocking-banner";
import { TableFilters, type FilterField } from "@/components/ui/table-filters";
import { parseDateParam } from "@/lib/table-params";
import { parseIsoDateStrict, formatDate } from "@/lib/format/date";
import { formatQuantity } from "@/lib/validation/quantity";

/**
 * RF-21: sales, costs and margin, recalculated on every request. Plain
 * numbers and tables — no chart library, per the 3G performance budget.
 *
 * The period and customer-category filters are a documented extension
 * beyond the SDD's parameterless /api/stats/summary: TableFilters keeps the
 * page fully server-rendered (no client JS, one request per filter change,
 * shareable/bookmarkable URL) rather than turning this into a client
 * component with its own fetch. Sales are filtered by Sale.saleDate and
 * costs by Expense.date — the business date on each record, not when it
 * was saved.
 *
 * The customer-category filter (customerType) only narrows sales-derived
 * figures — Total sales and the customer/product breakdowns. Total costs
 * and Expenses-by-category are always the full, unfiltered expense total
 * for the period, since Expense has no notion of customer category; Margin
 * is filtered-sales minus unfiltered-costs, so it is not a "B2B margin" in
 * the strict sense when a category filter is active.
 */
export default async function StatisticsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; category?: string }>;
}) {
  await requirePermission("STATISTICS", "READ");

  const sp = await searchParams;
  const { from: fromRaw, to: toRaw, category: categoryRaw } = sp;

  const from = fromRaw ? parseIsoDateStrict(fromRaw) : null;
  const to = toRaw ? parseIsoDateStrict(toRaw) : null;
  const invalidRange = (fromRaw && !from) || (toRaw && !to);
  const customerType =
    categoryRaw === "WHOLESALE_B2B" || categoryRaw === "RETAIL_B2C" ? categoryRaw : undefined;

  // Typed explicitly: an inferred literal widens customerType to string,
  // which Prisma's enum filter rejects under exactOptionalPropertyTypes.
  const period: StatsPeriod = {
    from: parseDateParam(fromRaw),
    to: parseDateParam(toRaw),
    customerType,
  };

  const [summary, salesByCustomer, salesByProduct, expensesByCategory] = invalidRange
    ? [null, null, null, null]
    : await Promise.all([
        getStatsSummary(period),
        getSalesByCustomer(period),
        getSalesByProduct(period),
        getExpensesByCategory({ from: period.from, to: period.to }),
      ]);

  const filters: FilterField[] = [
    { kind: "date", name: "from", label: "From" },
    { kind: "date", name: "to", label: "To" },
    {
      kind: "select",
      name: "category",
      label: "Customer category",
      options: [
        { value: "", label: "All" },
        { value: "WHOLESALE_B2B", label: "Wholesale / B2B" },
        { value: "RETAIL_B2C", label: "Retail / B2C" },
      ],
    },
  ];

  const activeParams = { from: sp.from, to: sp.to, category: sp.category };

  const customerColumns: DataTableColumn<CustomerSalesRow>[] = [
    { key: "customer", header: "Customer", render: (r) => r.customerName },
    {
      key: "total",
      header: "Total sales",
      align: "right",
      render: (r) => <Money valueMinor={r.totalSalesMinor} />,
    },
  ];

  const productColumns: DataTableColumn<ProductSalesRow>[] = [
    { key: "product", header: "Product", render: (r) => r.productName },
    {
      key: "quantity",
      header: "Quantity",
      align: "right",
      render: (r) => formatQuantity(r.totalQuantityMilliUnits, r.unit),
    },
  ];

  const expenseCategoryColumns: DataTableColumn<ExpenseCategoryRow>[] = [
    { key: "category", header: "Category", render: (r) => r.categoryName },
    {
      key: "total",
      header: "Total amount",
      align: "right",
      render: (r) => <Money valueMinor={r.totalAmountMinor} />,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-lg font-semibold">Statistics</h1>

      <TableFilters action="/statistics" fields={filters} values={activeParams} />

      {invalidRange && (
        <BlockingBanner
          title="Invalid date range"
          reason="Enter valid calendar dates for both From and To, or leave them blank for an all-time total."
        />
      )}

      {summary && (
        <>
          <p className="text-xs text-muted">
            {from || to
              ? `Showing: ${from ? formatDate(from) : "the beginning"} – ${to ? formatDate(to) : "now"}`
              : "Showing: all time"}
          </p>

          <div className="grid max-w-2xl grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded border border-border-subtle p-4">
              <div className="text-sm text-muted">Total sales</div>
              <div className="mt-1 text-xl font-semibold tabular">
                <Money valueMinor={summary.totalSalesMinor} />
              </div>
            </div>
            <div className="rounded border border-border-subtle p-4">
              <div className="text-sm text-muted">Total costs</div>
              <div className="mt-1 text-xl font-semibold tabular">
                <Money valueMinor={summary.totalCostsMinor} />
              </div>
            </div>
            <div className="rounded border border-border-subtle p-4">
              <div className="text-sm text-muted">Margin</div>
              <div className="mt-1 text-xl font-semibold tabular">
                <Money valueMinor={summary.marginMinor} />
              </div>
            </div>
          </div>

          <section className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold">Sells by customer</h2>
            <DataTable
              columns={customerColumns}
              rows={salesByCustomer ?? []}
              getRowKey={(r) => r.customerId ?? "retail"}
              emptyMessage="No sales in this period."
              caption="Sells by customer"
            />
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold">Sells by product</h2>
            <DataTable
              columns={productColumns}
              rows={salesByProduct ?? []}
              getRowKey={(r) => r.productId}
              emptyMessage="No sales in this period."
              caption="Sells by product"
            />
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold">Expenses by category</h2>
            <DataTable
              columns={expenseCategoryColumns}
              rows={expensesByCategory ?? []}
              getRowKey={(r) => r.categoryId}
              emptyMessage="No expenses in this period."
              caption="Expenses by category"
            />
          </section>
        </>
      )}
    </div>
  );
}
