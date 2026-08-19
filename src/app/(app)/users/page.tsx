import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth/guard";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Badge } from "@/components/ui/badge";
import { UserActiveToggle } from "./user-active-toggle";
import { DeleteUserButton } from "./delete-user-button";
import type { User } from "@prisma/client";

/** RF-23: user management is Administrator-only. */
export default async function UsersPage() {
  const actor = await requirePermission("USERS", "WRITE");

  // Soft-deleted users are excluded entirely — no filter to reveal them.
  const users = await prisma.user.findMany({ where: { deletedAt: null }, orderBy: { username: "asc" } });

  const columns: DataTableColumn<User>[] = [
    { key: "username", header: "Username", render: (u) => u.username },
    { key: "role", header: "Role", render: (u) => ROLE_LABELS[u.role] },
    {
      key: "active",
      header: "Status",
      render: (u) => (u.active ? <Badge tone="success">Active</Badge> : <Badge tone="neutral">Inactive</Badge>),
    },
    { key: "toggle", header: "", render: (u) => <UserActiveToggle userId={u.id} active={u.active} /> },
    {
      key: "delete",
      header: "",
      render: (u) => (u.id === actor.id ? null : <DeleteUserButton userId={u.id} username={u.username} />),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-semibold">Users</h1>
        <div className="flex flex-wrap gap-3 text-sm">
          <Link href="/users/permissions" className="text-accent underline">
            Manage permissions
          </Link>
          <Link href="/users/new" className="text-accent underline">
            New user
          </Link>
        </div>
      </div>
      <DataTable columns={columns} rows={users} getRowKey={(u) => u.id} emptyMessage="No users." caption="Users" />
    </div>
  );
}
