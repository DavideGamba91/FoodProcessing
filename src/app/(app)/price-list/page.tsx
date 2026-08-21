import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission, getCurrentUser } from "@/lib/auth/guard";
import { can } from "@/lib/auth/permissions";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Money } from "@/components/ui/money";
import { EmptyState } from "@/components/ui/empty-state";
import { TableFilters, type FilterField } from "@/components/ui/table-filters";
import { parseSort } from "@/lib/table-params";
import { PriceEditRow } from "./price-edit-row";
import { MinQtyEditRow } from "./min-qty-edit-row";
import { ProductNameCell } from "./product-name-cell";
import { CategoryEditCell } from "./category-edit-cell";
import { DeleteProductButton } from "./delete-product-button";
import { formatQuantity } from "@/lib/validation/quantity";
import type { Prisma } from "@prisma/client";

interface ProductRow {
  id: string;
  name: string;
  unit: "KG" | "PIECE";
  categoryId: string;
  categoryName: string;
  wholesaleMinor: number | null;
  retailMinor: number | null;
  wholesaleMinQtyMilli: number | null;
  everSold: boolean;
}

/**
 * Name, unit and category are sortable. The two price columns are assembled
 * in JS from a filtered `prices` relation (one ListPrice row per customer
 * type), and Prisma cannot order by that — so those headers stay plain text
 * rather than offer a sort that would silently order by something else.
 */
const SORTABLE = ["name", "unit", "category"] as const;

export default async function PriceListPage({
  searchParams,
}: {
  searchParams: Promise<{ sort?: string; dir?: string; q?: string; unit?: string; category?: string }>;
}) {
  await requirePermission("PRICE_LIST", "READ");
  const user = await getCurrentUser();
  const [canCreate, canUpdate, canDelete] = user
    ? await Promise.all([
        can(user.role, "PRICE_LIST", "CREATE"),
        can(user.role, "PRICE_LIST", "UPDATE"),
        can(user.role, "PRICE_LIST", "DELETE"),
      ])
    : [false, false, false];

  const sp = await searchParams;
  const sort = parseSort(sp, SORTABLE, { key: "name", dir: "asc" });
  const unitFilter = sp.unit === "KG" || sp.unit === "PIECE" ? sp.unit : undefined;
  const nameFilter = sp.q?.trim() || undefined;
  const categoryFilter = sp.category?.trim() || undefined;
  const isFiltered =
    unitFilter !== undefined || nameFilter !== undefined || categoryFilter !== undefined;

  // "category" is a relation; the rest are Product's own columns.
  const orderBy: Prisma.ProductOrderByWithRelationInput =
    sort.key === "category" ? { category: { name: sort.dir } } : { [sort.key]: sort.dir };

  const [products, activeCategories] = await Promise.all([
    prisma.product.findMany({
      where: {
        active: true,
        ...(unitFilter ? { unit: unitFilter } : {}),
        ...(nameFilter ? { name: { contains: nameFilter, mode: "insensitive" as const } } : {}),
        ...(categoryFilter ? { categoryId: categoryFilter } : {}),
      },
      include: { prices: true, category: true, _count: { select: { saleLines: true } } },
      orderBy,
    }),
    prisma.productCategory.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
  ]);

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
    {
      kind: "select",
      name: "category",
      label: "Category",
      options: [
        { value: "", label: "All categories" },
        ...activeCategories.map((c) => ({ value: c.id, label: c.name })),
      ],
    },
  ];

  const rows: ProductRow[] = products.map((p) => {
    const wholesale = p.prices.find((pr) => pr.customerType === "WHOLESALE_B2B");
    const retail = p.prices.find((pr) => pr.customerType === "RETAIL_B2C");
    return {
      id: p.id,
      name: p.name,
      unit: p.unit,
      categoryId: p.categoryId,
      categoryName: p.category.name,
      wholesaleMinor: wholesale ? Math.round(Number(wholesale.price) * 100) : null,
      retailMinor: retail ? Math.round(Number(retail.price) * 100) : null,
      wholesaleMinQtyMilli:
        wholesale?.minQuantity != null ? Math.round(Number(wholesale.minQuantity) * 1000) : null,
      everSold: p._count.saleLines > 0,
    };
  });

  const columns: DataTableColumn<ProductRow>[] = [
    {
      key: "name",
      header: "Product",
      sortKey: "name",
      render: (r) => (canUpdate ? <ProductNameCell productId={r.id} name={r.name} /> : r.name),
    },
    {
      key: "unit",
      header: "Unit",
      sortKey: "unit",
      render: (r) => (r.unit === "KG" ? "kg" : "piece"),
    },
    {
      key: "category",
      header: "Category",
      sortKey: "category",
      render: (r) =>
        canUpdate ? (
          <CategoryEditCell
            productId={r.id}
            categoryId={r.categoryId}
            categories={
              activeCategories.some((c) => c.id === r.categoryId)
                ? activeCategories
                : [{ id: r.categoryId, name: r.categoryName }, ...activeCategories]
            }
          />
        ) : (
          r.categoryName
        ),
    },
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
      key: "wholesaleMinQty",
      header: "Min. Order (Wholesale)",
      align: "right",
      render: (r) =>
        canUpdate ? (
          <MinQtyEditRow productId={r.id} unit={r.unit} currentMilli={r.wholesaleMinQtyMilli} />
        ) : r.wholesaleMinQtyMilli !== null ? (
          formatQuantity(r.wholesaleMinQtyMilli, r.unit)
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-semibold">Price List</h1>
        <div className="flex flex-wrap gap-3 text-sm">
          {canCreate && (
            <Link href="/price-list/categories" className="text-accent underline">
              Manage categories
            </Link>
          )}
          {canCreate && (
            <Link href="/price-list/new" className="text-accent underline">
              New product
            </Link>
          )}
        </div>
      </div>

      <TableFilters
        action="/price-list"
        fields={FILTERS}
        values={{ q: sp.q, unit: sp.unit, category: sp.category }}
        hidden={{ sort: sp.sort, dir: sp.dir }}
      />

      {/*
       * The "add the first product" empty state is only right when the table
       * is genuinely empty. Under a filter that matches nothing, the table
       * renders its own "no matches" message instead.
       */}
      {rows.length === 0 && !isFiltered ? (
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
          emptyMessage="No products match these filters."
          caption="Products with their wholesale and retail prices"
          sort={sort}
          basePath="/price-list"
          params={{ q: sp.q, unit: sp.unit, category: sp.category }}
        />
      )}
    </div>
  );
}
