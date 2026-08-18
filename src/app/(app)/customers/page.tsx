import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission, getCurrentUser } from "@/lib/auth/guard";
import { can } from "@/lib/auth/permissions";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { DeleteCustomerButton } from "./delete-customer-button";
import type { Customer } from "@prisma/client";

export default async function CustomersPage() {
  await requirePermission("SALES_STOCK", "READ");
  const user = await getCurrentUser();
  const [canCreate, canUpdate, canDelete] = user
    ? await Promise.all([
        can(user.role, "SALES_STOCK", "CREATE"),
        can(user.role, "SALES_STOCK", "UPDATE"),
        can(user.role, "SALES_STOCK", "DELETE"),
      ])
    : [false, false, false];

  const customers = await prisma.customer.findMany({ orderBy: { name: "asc" } });

  const columns: DataTableColumn<Customer>[] = [
    { key: "name", header: "Name", render: (c) => c.name },
    { key: "address", header: "Address", render: (c) => c.address },
    { key: "contactName", header: "Contact", render: (c) => c.contactName },
    { key: "contactEmail", header: "Email", render: (c) => c.contactEmail },
    { key: "contactPhone", header: "Phone", render: (c) => c.contactPhone },
    ...(canUpdate
      ? [
          {
            key: "edit",
            header: "",
            render: (c: Customer) => (
              <Link href={`/customers/${c.id}/edit`} className="text-accent underline">
                Edit
              </Link>
            ),
          } satisfies DataTableColumn<Customer>,
        ]
      : []),
    ...(canDelete
      ? [
          {
            key: "delete",
            header: "",
            render: (c: Customer) => <DeleteCustomerButton customerId={c.id} name={c.name} />,
          } satisfies DataTableColumn<Customer>,
        ]
      : []),
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">Customers</h1>
        {canCreate && (
          <Link href="/customers/new" className="text-sm text-accent underline">
            New customer
          </Link>
        )}
      </div>

      {customers.length === 0 ? (
        <EmptyState
          message="No B2B customers yet."
          actionHref={canCreate ? "/customers/new" : undefined}
          actionLabel={canCreate ? "Add the first customer" : undefined}
        />
      ) : (
        <DataTable
          columns={columns}
          rows={customers}
          getRowKey={(c) => c.id}
          emptyMessage="No B2B customers yet."
          caption="Wholesale / B2B customers"
        />
      )}
    </div>
  );
}
