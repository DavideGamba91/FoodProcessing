import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission, getCurrentUser } from "@/lib/auth/guard";
import { can } from "@/lib/auth/permissions";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { Money } from "@/components/ui/money";
import { DateText } from "@/components/ui/date-text";
import { Pagination } from "@/components/ui/pagination";
import { TableFilters, type FilterField } from "@/components/ui/table-filters";
import { parseSort, parseDateParam } from "@/lib/table-params";
import { DeleteSaleButton } from "./delete-sale-button";
import type { Sale, Customer, Prisma } from "@prisma/client";

const PAGE_SIZE = 25;

type SaleRow = Sale & { customer: Customer | null };

/**
 * Deliberately no "customer" key: customerId is null for every Retail sale,
 * and null ordering through a relation is not portable across databases. The
 * customer is filterable instead, which is what the SDD asks for anyway
 * (section 2.3: "filtri opzionali (data, cliente)").
 */
const SORTABLE = ["saleDate", "netTotal", "customerType"] as const;

export default async function SalesPage({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string;
    sort?: string;
    dir?: string;
    from?: string;
    to?: string;
    customer?: string;
    type?: string;
  }>;
}) {
  await requirePermission("SALES_STOCK", "READ");
  const user = await getCurrentUser();
  const [canCreate, canDelete] = user
    ? await Promise.all([can(user.role, "SALES_STOCK", "CREATE"), can(user.role, "SALES_STOCK", "DELETE")])
    : [false, false];

  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const sort = parseSort(sp, SORTABLE, { key: "saleDate", dir: "desc" });

  const from = parseDateParam(sp.from);
  const to = parseDateParam(sp.to);
  const customerId = sp.customer?.trim() || undefined;
  const customerType =
    sp.type === "WHOLESALE_B2B" || sp.type === "RETAIL_B2C" ? sp.type : undefined;
  const isFiltered =
    from !== undefined || to !== undefined || customerId !== undefined || customerType !== undefined;

  // gte/lte are inclusive, so "1st to 31st" contains both ends, as users expect.
  // Typed explicitly: an inferred literal widens customerType to string, which
  // Prisma's enum filter rejects under exactOptionalPropertyTypes.
  const where: Prisma.SaleWhereInput = {
    ...(from || to
      ? { saleDate: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } }
      : {}),
    ...(customerId ? { customerId } : {}),
    ...(customerType ? { customerType } : {}),
  };

  const [sales, total, customers] = await Promise.all([
    prisma.sale.findMany({
      where,
      include: { customer: true },
      orderBy: { [sort.key]: sort.dir },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    // Same `where` as the query above: counting everything here would make the
    // pagination footer promise pages that the filter has already excluded.
    prisma.sale.count({ where }),
    prisma.customer.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);

  const filters: FilterField[] = [
    { kind: "date", name: "from", label: "From" },
    { kind: "date", name: "to", label: "To" },
    {
      kind: "select",
      name: "customer",
      label: "Customer",
      options: [
        { value: "", label: "All customers" },
        ...customers.map((c) => ({ value: c.id, label: c.name })),
      ],
    },
    {
      kind: "select",
      name: "type",
      label: "Type",
      options: [
        { value: "", label: "All" },
        { value: "WHOLESALE_B2B", label: "Wholesale / B2B" },
        { value: "RETAIL_B2C", label: "Retail / B2C" },
      ],
    },
  ];

  const activeParams = {
    from: sp.from,
    to: sp.to,
    customer: sp.customer,
    type: sp.type,
  };

  const columns: DataTableColumn<SaleRow>[] = [
    {
      key: "date",
      header: "Date",
      sortKey: "saleDate",
      render: (s) => <DateText value={s.saleDate} />,
    },
    {
      key: "customer",
      header: "Customer",
      // Sorts by customerType, not customer name: the name is null for every
      // Retail sale. Ascending groups the B2B sales, descending the Retail ones.
      sortKey: "customerType",
      render: (s) => s.customer?.name ?? "Retail",
    },
    {
      key: "invoiceNumber",
      header: "Invoice n.",
      render: (s) => s.invoiceNumber ?? "—",
    },
    {
      key: "total",
      header: "Total",
      align: "right",
      sortKey: "netTotal",
      render: (s) => <Money valueMinor={Math.round(Number(s.netTotal) * 100)} />,
    },
    {
      key: "view",
      header: "",
      render: (s) => (
        <Link href={`/sales/${s.id}`} className="text-accent underline">
          View
        </Link>
      ),
    },
    ...(canDelete
      ? [
          {
            key: "delete",
            header: "",
            render: (s: SaleRow) => <DeleteSaleButton saleId={s.id} />,
          } satisfies DataTableColumn<SaleRow>,
        ]
      : []),
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-semibold">Sales</h1>
        {canCreate && (
          <Link href="/sales/new" className="text-sm text-accent underline">
            New sale
          </Link>
        )}
      </div>

      <TableFilters
        action="/sales"
        fields={filters}
        values={activeParams}
        hidden={{ sort: sp.sort, dir: sp.dir }}
      />

      {sales.length === 0 && !isFiltered ? (
        <EmptyState
          message="No sales recorded yet."
          actionHref={canCreate ? "/sales/new" : undefined}
          actionLabel={canCreate ? "Register the first sale" : undefined}
        />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={sales}
            getRowKey={(s) => s.id}
            emptyMessage="No sales match these filters."
            caption="Sales"
            sort={sort}
            basePath="/sales"
            params={activeParams}
          />
          <Pagination
            page={page}
            pageCount={Math.ceil(total / PAGE_SIZE)}
            baseHref="/sales"
            params={{ ...activeParams, sort: sp.sort, dir: sp.dir }}
          />
        </>
      )}
    </div>
  );
}
