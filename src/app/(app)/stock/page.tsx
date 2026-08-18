import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission, getCurrentUser } from "@/lib/auth/guard";
import { can } from "@/lib/auth/permissions";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { AdjustStockButton } from "./adjust-stock-button";
import type { Stock, Product } from "@prisma/client";

type StockRow = Stock & { product: Product };

/** RF-15: current value only, no history. */
export default async function StockPage() {
  await requirePermission("SALES_STOCK", "READ");
  const user = await getCurrentUser();
  // A stock load records a new production event, the same shape as
  // registering a sale, so it is gated on CREATE rather than UPDATE even
  // though it technically increments an existing Stock row.
  const [canCreate, canUpdate] = user
    ? await Promise.all([
        can(user.role, "SALES_STOCK", "CREATE"),
        can(user.role, "SALES_STOCK", "UPDATE"),
      ])
    : [false, false];

  const rows = await prisma.stock.findMany({
    include: { product: true },
    orderBy: { product: { name: "asc" } },
  });

  const columns: DataTableColumn<StockRow>[] = [
    { key: "name", header: "Product", render: (r) => r.product.name },
    {
      key: "quantity",
      header: "Current stock",
      align: "right",
      render: (r) => `${Number(r.currentQuantity).toFixed(r.unit === "KG" ? 3 : 0)} ${r.unit === "KG" ? "kg" : "pc"}`,
    },
    ...(canUpdate
      ? [
          {
            key: "adjust",
            header: "",
            render: (r: StockRow) => (
              <AdjustStockButton
                productId={r.productId}
                productName={r.product.name}
                unit={r.unit}
                currentQuantity={Number(r.currentQuantity).toFixed(r.unit === "KG" ? 3 : 0)}
              />
            ),
          } satisfies DataTableColumn<StockRow>,
        ]
      : []),
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">Stock</h1>
        {canCreate && (
          <Link href="/stock/load" className="text-sm text-accent underline">
            Load stock
          </Link>
        )}
      </div>
      <DataTable
        columns={columns}
        rows={rows}
        getRowKey={(r) => r.productId}
        emptyMessage="No products yet."
        caption="Current stock per product"
      />
    </div>
  );
}
