import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission, getCurrentUser } from "@/lib/auth/guard";
import { can } from "@/lib/auth/permissions";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Money } from "@/components/ui/money";
import { EmptyState } from "@/components/ui/empty-state";
import { PriceEditRow } from "./price-edit-row";
import { ProductNameCell } from "./product-name-cell";
import { DeleteProductButton } from "./delete-product-button";

interface ProductRow {
  id: string;
  name: string;
  unit: "KG" | "PIECE";
  wholesaleMinor: number | null;
  retailMinor: number | null;
  everSold: boolean;
}

export default async function PriceListPage() {
  await requirePermission("PRICE_LIST", "READ");
  const user = await getCurrentUser();
  const [canCreate, canUpdate, canDelete] = user
    ? await Promise.all([
        can(user.role, "PRICE_LIST", "CREATE"),
        can(user.role, "PRICE_LIST", "UPDATE"),
        can(user.role, "PRICE_LIST", "DELETE"),
      ])
    : [false, false, false];

  const products = await prisma.product.findMany({
    where: { active: true },
    include: { prices: true, _count: { select: { saleLines: true } } },
    orderBy: { name: "asc" },
  });

  const rows: ProductRow[] = products.map((p) => {
    const wholesale = p.prices.find((pr) => pr.customerType === "WHOLESALE_B2B");
    const retail = p.prices.find((pr) => pr.customerType === "RETAIL_B2C");
    return {
      id: p.id,
      name: p.name,
      unit: p.unit,
      wholesaleMinor: wholesale ? Math.round(Number(wholesale.price) * 100) : null,
      retailMinor: retail ? Math.round(Number(retail.price) * 100) : null,
      everSold: p._count.saleLines > 0,
    };
  });

  const columns: DataTableColumn<ProductRow>[] = [
    {
      key: "name",
      header: "Product",
      render: (r) => (canUpdate ? <ProductNameCell productId={r.id} name={r.name} /> : r.name),
    },
    { key: "unit", header: "Unit", render: (r) => (r.unit === "KG" ? "kg" : "piece") },
    {
      key: "wholesale",
      header: "Wholesale / B2B (MWK)",
      align: "right",
      render: (r) =>
        canUpdate ? (
          <PriceEditRow productId={r.id} customerType="WHOLESALE_B2B" currentMinor={r.wholesaleMinor} />
        ) : r.wholesaleMinor !== null ? (
          <Money valueMinor={r.wholesaleMinor} />
        ) : (
          "—"
        ),
    },
    {
      key: "retail",
      header: "Retail / B2C (MWK)",
      align: "right",
      render: (r) =>
        canUpdate ? (
          <PriceEditRow productId={r.id} customerType="RETAIL_B2C" currentMinor={r.retailMinor} />
        ) : r.retailMinor !== null ? (
          <Money valueMinor={r.retailMinor} />
        ) : (
          "—"
        ),
    },
    ...(canDelete
      ? [
          {
            key: "delete",
            header: "",
            // Requested: only a product never sold may be deleted — the
            // action itself also enforces this, this just avoids offering
            // a button that would only ever come back with an error.
            render: (r: ProductRow) =>
              r.everSold ? (
                <span className="text-xs text-muted" title="This product has sales history and cannot be deleted">
                  —
                </span>
              ) : (
                <DeleteProductButton productId={r.id} name={r.name} />
              ),
          } satisfies DataTableColumn<ProductRow>,
        ]
      : []),
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">Price List</h1>
        {canCreate && (
          <Link href="/price-list/new" className="text-sm text-accent underline">
            New product
          </Link>
        )}
      </div>

      {rows.length === 0 ? (
        <EmptyState
          message="No products yet."
          actionHref={canCreate ? "/price-list/new" : undefined}
          actionLabel={canCreate ? "Add the first product" : undefined}
        />
      ) : (
        <DataTable
          columns={columns}
          rows={rows}
          getRowKey={(r) => r.id}
          emptyMessage="No products yet."
          caption="Products with their wholesale and retail prices"
        />
      )}
    </div>
  );
}
