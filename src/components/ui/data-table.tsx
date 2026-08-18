export interface DataTableColumn<T> {
  key: string;
  header: string;
  align?: "left" | "right";
  render: (row: T) => React.ReactNode;
}

/**
 * Plain server-rendered table, no client JS, no sorting or virtualisation —
 * deliberately, per the <=3s-on-3G budget. Money/quantity columns should
 * pass align="right" and rely on the `tabular` utility class (via Money) so
 * digits don't jitter between rows.
 */
export function DataTable<T>({
  columns,
  rows,
  getRowKey,
  emptyMessage,
  caption,
}: {
  columns: DataTableColumn<T>[];
  rows: T[];
  getRowKey: (row: T) => string;
  emptyMessage: string;
  caption?: string;
}) {
  if (rows.length === 0) {
    return <p className="p-4 text-sm text-muted">{emptyMessage}</p>;
  }

  return (
    <table className="w-full text-sm">
      {caption && <caption className="sr-only">{caption}</caption>}
      <thead>
        <tr className="border-b border-border-subtle text-left text-muted">
          {columns.map((col) => (
            <th
              key={col.key}
              scope="col"
              className={`px-3 py-2 font-medium ${col.align === "right" ? "text-right" : "text-left"}`}
            >
              {col.header}
            </th>
          ))}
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
  );
}
