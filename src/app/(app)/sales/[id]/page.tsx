import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePermission, getCurrentUser } from "@/lib/auth/guard";
import { can } from "@/lib/auth/permissions";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Money } from "@/components/ui/money";
import { DateText } from "@/components/ui/date-text";
import { formatQuantity } from "@/lib/validation/quantity";
import { DeleteSaleButton } from "../delete-sale-button";
import type { SaleLine, Product } from "@prisma/client";

type LineRow = SaleLine & { product: Product };

/**
 * RF-03: every price and quantity shown here comes from the sale line
 * itself (unitPriceApplied, quantity, lineTotal) — never from a join to the
 * current ListPrice. A price change made after this sale cannot alter what
 * is displayed here.
 */
export default async function SaleDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("SALES_STOCK", "READ");
  const { id } = await params;
  const user = await getCurrentUser();
  const [canUpdate, canDelete] = user
    ? await Promise.all([can(user.role, "SALES_STOCK", "UPDATE"), can(user.role, "SALES_STOCK", "DELETE")])
    : [false, false];

  const sale = await prisma.sale.findUnique({
    where: { id },
    include: { customer: true, lines: { include: { product: true } } },
  });

  if (!sale) {
    notFound();
  }

  const columns: DataTableColumn<LineRow>[] = [
    { key: "product", header: "Product", render: (l) => l.product.name },
    {
      key: "quantity",
      header: "Quantity",
      align: "right",
      render: (l) => formatQuantity(Math.round(Number(l.quantity) * 1000), l.product.unit),
    },
    {
      key: "unitPrice",
      header: "Price applied",
      align: "right",
      render: (l) => <Money valueMinor={Math.round(Number(l.unitPriceApplied) * 100)} />,
    },
    {
      key: "lineTotal",
      header: "Line total",
      align: "right",
      render: (l) => <Money valueMinor={Math.round(Number(l.lineTotal) * 100)} />,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-semibold">Sale #{sale.id}</h1>
        <div className="flex items-center gap-3 text-sm">
          {canUpdate && (
            <Link href={`/sales/${sale.id}/edit`} className="text-accent underline">
              Edit
            </Link>
          )}
          {canDelete && <DeleteSaleButton saleId={sale.id} redirectOnSuccess />}
        </div>
      </div>

      <p className="text-xs text-muted">
        Prices shown are those applied at the time of sale — they do not change if the price list is
        updated later.
      </p>

      <div className="grid max-w-lg grid-cols-1 gap-4 text-sm sm:grid-cols-2">
        <div>
          <div className="text-muted">Date</div>
          <DateText value={sale.saleDate} />
        </div>
        <div>
          <div className="text-muted">Customer</div>
          {sale.customer?.name ?? "Retail / B2C"}
        </div>
        <div>
          <div className="text-muted">Invoice n.</div>
          {sale.invoiceNumber ?? "—"}
        </div>
      </div>

      <DataTable columns={columns} rows={sale.lines} getRowKey={(l) => l.id} emptyMessage="No lines." caption="Sale lines" />

      <div className="flex max-w-sm flex-col gap-2 self-end rounded border border-border-subtle p-4 text-sm">
        <div className="flex items-center justify-between font-semibold">
          <span>Net total</span>
          <Money valueMinor={Math.round(Number(sale.netTotal) * 100)} />
        </div>
      </div>
    </div>
  );
}
