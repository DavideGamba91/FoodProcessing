import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission, getCurrentUser } from "@/lib/auth/guard";
import { can } from "@/lib/auth/permissions";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { TableFilters, type FilterField } from "@/components/ui/table-filters";
import { parseSort } from "@/lib/table-params";
import { AdjustStockButton } from "./adjust-stock-button";
import type { Stock, Product, Prisma } from "@prisma/client";

type StockRow = Stock & { product: Product };

/** "name" orders through the product relation; "quantity" on Stock's own column. */
const SORTABLE = ["name", "quantity"] as const;

const FILTERS: FilterField[] = [
  { kind: "text", name: "q", label: "Product", placeholder: "Search by name" },
  {
    kind: "select",
    name: "unit",
    label: "Unit",
    options: [
      { value: "", label: "All" },
      { value: "KG", label: "kg" },
      { value: "PIECE", label: "piece" },
    ],
  },
];

/** RF-15: current value only, no history. */
export default async function StockPage({
  searchParams,
}: {
  searchParams: Promise<{ sort?: string; dir?: string; q?: string; unit?: string }>;
}) {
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

  const sp = await searchParams;
  const sort = parseSort(sp, SORTABLE, { key: "name", dir: "asc" });
  const unitFilter = sp.unit === "KG" || sp.unit === "PIECE" ? sp.unit : undefined;
  const nameFilter = sp.q?.trim() || undefined;
  const isFiltered = unitFilter !== undefined || nameFilter !== undefined;

  const orderBy: Prisma.StockOrderByWithRelationInput =
    sort.key === "name" ? { product: { name: sort.dir } } : { currentQuantity: sort.dir };

  const where: Prisma.StockWhereInput = {
    ...(unitFilter ? { unit: unitFilter } : {}),
    ...(nameFilter
      ? { product: { name: { contains: nameFilter, mode: "insensitive" as const } } }
      : {}),
  };

  const rows = await prisma.stock.findMany({
    where,
    include: { product: true },
    orderBy,
  });

  const columns: DataTableColumn<StockRow>[] = [
    { key: "name", header: "Product", sortKey: "name", render: (r) => r.product.name },
    {
      key: "quantity",
      header: "Current stock",
      align: "right",
      sortKey: "quantity",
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-semibold">Finished goods stock</h1>
        {canCreate && (
          <Link href="/stock/load" className="text-sm text-accent underline">
            Load stock
          </Link>
        )}
      </div>
      <TableFilters
        action="/stock"
        fields={FILTERS}
        values={{ q: sp.q, unit: sp.unit }}
        hidden={{ sort: sp.sort, dir: sp.dir }}
      />
      <DataTable
        columns={columns}
        rows={rows}
        getRowKey={(r) => r.productId}
        emptyMessage={isFiltered ? "No products match these filters." : "No products yet."}
        caption="Current stock per product"
        sort={sort}
        basePath="/stock"
        params={{ q: sp.q, unit: sp.unit }}
      />
    </div>
  );
}
