import Link from "next/link";
import type { Route } from "next";
import { buildHref, toggleDir, type SortState } from "@/lib/table-params";

export interface DataTableColumn<T> {
  key: string;
  header: string;
  align?: "left" | "right";
  /**
   * The database field this column orders by. Set it only when the column can
   * be ordered in the database: columns computed in JS after the query — the
   * price-list price columns (a filtered `prices` relation) and the expenses
   * "detail" column (three nullable fields) — must leave this unset rather
   * than offer a sort that would order by the wrong thing.
   */
  sortKey?: string;
  render: (row: T) => React.ReactNode;
}

/**
 * Plain server-rendered table. Sorting is links, not client JS, so the
 * <=3s-on-3G budget is untouched and the ordering applies to the whole result
 * set rather than the current page's 25 rows. Money/quantity columns should
 * pass align="right" and rely on the `tabular` utility class (via Money) so
 * digits don't jitter between rows.
 */
export function DataTable<T>({
  columns,
  rows,
  getRowKey,
  emptyMessage,
  caption,
  sort,
  basePath,
  params,
}: {
  columns: DataTableColumn<T>[];
  rows: T[];
  getRowKey: (row: T) => string;
  emptyMessage: string;
  caption?: string;
  /** Current ordering. Omit for a table that does not sort. */
  sort?: SortState;
  /** Path the header links point at, e.g. "/price-list". Required for sorting. */
  basePath?: string;
  /** Active filters, preserved when re-sorting. */
  params?: Record<string, string | number | undefined>;
}) {
  if (rows.length === 0) {
    return <p className="p-4 text-sm text-muted">{emptyMessage}</p>;
  }

  // overflow-x-auto scopes horizontal scrolling to the table itself rather
  // than the page, so a table wider than a phone screen scrolls in place
  // instead of pushing the rest of the layout sideways. whitespace-nowrap
  // keeps cells from wrap-compressing into an unreadable stack of words.
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm whitespace-nowrap">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr className="border-b border-border-subtle text-left text-muted">
            {columns.map((col) => {
              const sortable =
                col.sortKey !== undefined && sort !== undefined && basePath !== undefined;
              const active = sortable && sort.key === col.sortKey;
              // Clicking the active column flips it; any other column starts ascending.
              const nextDir = active ? toggleDir(sort.dir) : "asc";
              return (
                <th
                  key={col.key}
                  scope="col"
                  aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}
                  className={`px-3 py-2 font-medium ${col.align === "right" ? "text-right" : "text-left"}`}
                >
                  {sortable ? (
                    <Link
                      href={
                        buildHref(basePath, {
                          ...params,
                          sort: col.sortKey,
                          dir: nextDir,
                          // Re-sorting invalidates the current page offset.
                          page: undefined,
                        }) as Route
                      }
                      className="inline-flex items-center gap-1 underline-offset-2 hover:underline"
                    >
                      {col.header}
                      {/* aria-hidden: aria-sort on the th already conveys this. */}
                      <span aria-hidden="true" className="text-xs">
                        {active ? (sort.dir === "asc" ? "↑" : "↓") : "↕"}
                      </span>
                    </Link>
                  ) : (
                    col.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={getRowKey(row)} className="border-b border-border-subtle last:border-0">
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={`px-3 py-2 ${col.align === "right" ? "text-right" : "text-left"}`}
                >
                  {col.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
