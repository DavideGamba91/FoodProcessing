import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission, getCurrentUser } from "@/lib/auth/guard";
import { can } from "@/lib/auth/permissions";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { Money } from "@/components/ui/money";
import { DateText } from "@/components/ui/date-text";
import { Pagination } from "@/components/ui/pagination";
import { DeleteSaleButton } from "./delete-sale-button";
import type { Sale, Customer } from "@prisma/client";

const PAGE_SIZE = 25;

type SaleRow = Sale & { customer: Customer | null };

export default async function SalesPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  await requirePermission("SALES_STOCK", "READ");
  const user = await getCurrentUser();
  const [canCreate, canDelete] = user
    ? await Promise.all([can(user.role, "SALES_STOCK", "CREATE"), can(user.role, "SALES_STOCK", "DELETE")])
    : [false, false];

  const { page: pageParam } = await searchParams;
  const page = Math.max(1, Number(pageParam) || 1);

  const [sales, total] = await Promise.all([
    prisma.sale.findMany({
      include: { customer: true },
      orderBy: { saleDate: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.sale.count(),
  ]);

  const columns: DataTableColumn<SaleRow>[] = [
    { key: "date", header: "Date", render: (s) => <DateText value={s.saleDate} /> },
    {
      key: "customer",
      header: "Customer",
      render: (s) => s.customer?.name ?? "Retail",
    },
    {
      key: "total",
      header: "Total",
      align: "right",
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
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">Sales</h1>
        {canCreate && (
          <Link href="/sales/new" className="text-sm text-accent underline">
            New sale
          </Link>
        )}
      </div>

      {sales.length === 0 ? (
        <EmptyState
          message="No sales recorded yet."
          actionHref={canCreate ? "/sales/new" : undefined}
          actionLabel={canCreate ? "Register the first sale" : undefined}
        />
      ) : (
        <>
          <DataTable columns={columns} rows={sales} getRowKey={(s) => s.id} emptyMessage="No sales recorded yet." caption="Sales" />
          <Pagination page={page} pageCount={Math.ceil(total / PAGE_SIZE)} baseHref="/sales" />
        </>
      )}
    </div>
  );
}
