import Link from "next/link";
import { requirePermission } from "@/lib/auth/guard";
import { getStatsSummary } from "@/server/statistics";
import { Money } from "@/components/ui/money";
import { DateField } from "@/components/ui/date-field";
import { BlockingBanner } from "@/components/ui/blocking-banner";
import { parseIsoDateStrict, formatDate } from "@/lib/format/date";

/**
 * RF-21: sales, costs and margin, recalculated on every request. Three
 * numbers — no chart library, per the 3G performance budget.
 *
 * The period filter is a documented extension beyond the SDD's
 * parameterless /api/stats/summary: a plain GET form keeps the page fully
 * server-rendered (no client JS, one request per filter change, shareable/
 * bookmarkable URL) rather than turning this into a client component with
 * its own fetch. Sales are filtered by Sale.saleDate and costs by
 * Expense.date — the business date on each record, not when it was saved.
 */
export default async function StatisticsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  await requirePermission("STATISTICS", "READ");

  const { from: fromRaw, to: toRaw } = await searchParams;

  const from = fromRaw ? parseIsoDateStrict(fromRaw) : null;
  const to = toRaw ? parseIsoDateStrict(toRaw) : null;
  const invalidRange = (fromRaw && !from) || (toRaw && !to);

  const summary = invalidRange
    ? null
    : await getStatsSummary({ from: from ?? undefined, to: to ?? undefined });

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-lg font-semibold">Statistics</h1>

      <form method="get" className="flex flex-wrap items-end gap-3">
        <DateField id="from" name="from" label="From" defaultValue={fromRaw} />
        <DateField id="to" name="to" label="To" defaultValue={toRaw} />
        <button
          type="submit"
          className="rounded bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover"
        >
          Apply
        </button>
        {(fromRaw || toRaw) && (
          <Link href="/statistics" className="px-2 py-2 text-sm text-accent underline">
            Clear
          </Link>
        )}
      </form>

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

          <div className="grid max-w-2xl grid-cols-3 gap-4">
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
        </>
      )}
    </div>
  );
}
