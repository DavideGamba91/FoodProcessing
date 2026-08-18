import { requirePermission } from "@/lib/auth/guard";
import { listAuditLog } from "@/server/audit-log";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { DateText } from "@/components/ui/date-text";
import { EmptyState } from "@/components/ui/empty-state";

const ACTION_LABELS: Record<string, string> = {
  PRICE_CREATE_UPDATE: "Price list update",
  SALE_REGISTER: "Sale registered",
  STOCK_LOAD: "Stock load",
  EXPENSE_REGISTER: "Expense registered",
  USER_MANAGEMENT: "User management",
};

interface EntryRow {
  id: string;
  action: string;
  entityRef: string;
  timestamp: Date;
  user: { username: string };
}

/** RF-24: Administrator only. Entries older than 90 days are purged automatically. */
export default async function AuditLogPage() {
  await requirePermission("AUDIT_LOG", "READ");

  const entries = (await listAuditLog({})) as EntryRow[];

  const columns: DataTableColumn<EntryRow>[] = [
    { key: "timestamp", header: "When", render: (e) => <DateText value={e.timestamp} withTime /> },
    { key: "user", header: "User", render: (e) => e.user.username },
    { key: "action", header: "Action", render: (e) => ACTION_LABELS[e.action] ?? e.action },
    { key: "ref", header: "Reference", render: (e) => e.entityRef },
  ];

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-lg font-semibold">Audit Log</h1>
      <p className="text-xs text-muted">Entries older than 90 days are removed automatically.</p>

      {entries.length === 0 ? (
        <EmptyState message="No audit entries yet." />
      ) : (
        <DataTable columns={columns} rows={entries} getRowKey={(e) => e.id} emptyMessage="No audit entries yet." caption="Audit log" />
      )}
    </div>
  );
}
