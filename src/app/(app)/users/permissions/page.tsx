import { requireAction } from "@/lib/auth/guard";
import { loadPermissionMatrix } from "@/lib/auth/permissions";
import { PermissionGridForm } from "./permission-grid-form";

/**
 * Runtime CRUD permission editor, requested directly: the Administrator can
 * grant/revoke Create/Read/Update/Delete for each role, per app section,
 * without a code deploy. Gated on USERS:UPDATE — the same capability that
 * lets an Administrator change a user's role, since editing what a role
 * *can do* is the same class of action as editing who *has* that role.
 */
export default async function PermissionsPage() {
  await requireAction("USERS", "UPDATE");

  const matrix = await loadPermissionMatrix();

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-lg font-semibold">Permissions</h1>
      <p className="text-xs text-muted">
        Changes take effect immediately for every user of that role. The Audit Log has no editable
        permissions — it is a read-only trail written automatically by every other action.
      </p>
      <PermissionGridForm matrix={matrix} />
    </div>
  );
}
