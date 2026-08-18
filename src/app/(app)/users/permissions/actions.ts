"use server";

import { revalidatePath } from "next/cache";
import { requireAction } from "@/lib/auth/guard";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { ROLES, RESOURCES, ACTIONS, type Resource, type Action } from "@/lib/auth/permissions";
import type { Role } from "@prisma/client";

export type SavePermissionsState = { status: "idle" } | { status: "error"; message: string };

/**
 * Reads the entire submitted grid from FormData (checkbox name convention:
 * "grant.{role}.{resource}.{action}" present when checked, absent when
 * not — the standard HTML checkbox behaviour) and upserts every cell in
 * one transaction, so a partial browser-side edit can never leave the
 * matrix in a state that reflects only some of the submitted changes.
 *
 * AUDIT_LOG is intentionally excluded from the writable grid: it has no
 * write capability for any role (see permissions.ts's module header), so
 * there is nothing meaningful to submit for it, and this action silently
 * ignores any grant.*.AUDIT_LOG.* fields rather than erroring on them.
 */
export async function savePermissionsAction(
  _prev: SavePermissionsState,
  formData: FormData,
): Promise<SavePermissionsState> {
  const actor = await requireAction("USERS", "UPDATE");

  const grants: Array<{ role: Role; resource: Resource; grant: Record<Action, boolean> }> = [];
  for (const role of ROLES) {
    for (const resource of RESOURCES) {
      if (resource === "AUDIT_LOG") continue;
      const grant = {} as Record<Action, boolean>;
      for (const action of ACTIONS) {
        grant[action] = formData.get(`grant.${role}.${resource}.${action}`) === "on";
      }
      grants.push({ role, resource, grant });
    }
  }

  await prisma.$transaction(async (tx) => {
    for (const { role, resource, grant } of grants) {
      await tx.rolePermission.upsert({
        where: { role_section: { role, section: resource } },
        update: { canCreate: grant.CREATE, canRead: grant.READ, canUpdate: grant.UPDATE, canDelete: grant.DELETE },
        create: {
          role,
          section: resource,
          canCreate: grant.CREATE,
          canRead: grant.READ,
          canUpdate: grant.UPDATE,
          canDelete: grant.DELETE,
        },
      });
    }
    await writeAudit(tx, {
      userId: actor.id,
      action: "PERMISSION_MANAGEMENT",
      entityRef: "Permission matrix updated",
    });
  });

  revalidatePath("/users/permissions");
  return { status: "idle" };
}
