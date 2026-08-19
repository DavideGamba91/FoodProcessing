import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission, getCurrentUser } from "@/lib/auth/guard";
import { can } from "@/lib/auth/permissions";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { TableFilters, type FilterField } from "@/components/ui/table-filters";
import { parseSort } from "@/lib/table-params";
import { DeleteCustomerButton } from "./delete-customer-button";
import type { Customer } from "@prisma/client";

/** Every displayed customer column is a plain String field, so all sort. */
const SORTABLE = ["name", "address", "contactName", "contactEmail", "contactPhone"] as const;

const FILTERS: FilterField[] = [
  { kind: "text", name: "q", label: "Name", placeholder: "Search by name" },
  { kind: "text", name: "contact", label: "Contact", placeholder: "Name or email" },
];

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ sort?: string; dir?: string; q?: string; contact?: string }>;
}) {
  await requirePermission("SALES_STOCK", "READ");
  const user = await getCurrentUser();
  const [canCreate, canUpdate, canDelete] = user
    ? await Promise.all([
        can(user.role, "SALES_STOCK", "CREATE"),
        can(user.role, "SALES_STOCK", "UPDATE"),
        can(user.role, "SALES_STOCK", "DELETE"),
      ])
    : [false, false, false];

  const sp = await searchParams;
  const sort = parseSort(sp, SORTABLE, { key: "name", dir: "asc" });
  const nameFilter = sp.q?.trim() || undefined;
  const contactFilter = sp.contact?.trim() || undefined;
  const isFiltered = nameFilter !== undefined || contactFilter !== undefined;

  const customers = await prisma.customer.findMany({
    where: {
      ...(nameFilter ? { name: { contains: nameFilter, mode: "insensitive" as const } } : {}),
      // One box searches both contact fields: users look for a person without
      // caring whether they remember the name or the email address.
      ...(contactFilter
        ? {
            OR: [
              { contactName: { contains: contactFilter, mode: "insensitive" as const } },
              { contactEmail: { contains: contactFilter, mode: "insensitive" as const } },
            ],
          }
        : {}),
    },
    orderBy: { [sort.key]: sort.dir },
  });

  const columns: DataTableColumn<Customer>[] = [
    { key: "name", header: "Name", sortKey: "name", render: (c) => c.name },
    { key: "address", header: "Address", sortKey: "address", render: (c) => c.address },
    { key: "contactName", header: "Contact", sortKey: "contactName", render: (c) => c.contactName },
    { key: "contactEmail", header: "Email", sortKey: "contactEmail", render: (c) => c.contactEmail },
    { key: "contactPhone", header: "Phone", sortKey: "contactPhone", render: (c) => c.contactPhone },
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-semibold">Customers</h1>
        {canCreate && (
          <Link href="/customers/new" className="text-sm text-accent underline">
            New customer
          </Link>
        )}
      </div>

      <TableFilters
        action="/customers"
        fields={FILTERS}
        values={{ q: sp.q, contact: sp.contact }}
        hidden={{ sort: sp.sort, dir: sp.dir }}
      />

      {/* "Add the first customer" is only right when the table is truly empty. */}
      {customers.length === 0 && !isFiltered ? (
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
          emptyMessage="No customers match these filters."
          caption="Wholesale / B2B customers"
          sort={sort}
          basePath="/customers"
          params={{ q: sp.q, contact: sp.contact }}
        />
      )}
    </div>
  );
}
