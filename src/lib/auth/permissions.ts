/**
 * The RBAC permission model. Grants are stored in the RolePermission table
 * (one row per role + section, four independent booleans: canCreate,
 * canRead, canUpdate, canDelete) and edited at runtime by the Administrator
 * via /users/permissions — this module used to hold a hardcoded TS table
 * instead; that table is now only the seed data (prisma/seed.ts), and this
 * file holds the lookup functions that read the database.
 *
 * Pure metadata (sections, actions, labels, nav items) lives in
 * permissions.constants.ts instead, which has no Prisma import and no
 * "server-only" marker — it is imported directly by "use client" components
 * (e.g. the permissions editor's grid form) that need the section/action
 * lists and display labels but not the database-backed lookups below. This
 * file re-exports everything from there, so existing server-side importers
 * only need one import path.
 *
 * Resources/"sections": the SDD's table has 6 columns (Listino, Vendite/
 * Magazzino, Spese, Statistiche, Log Azioni, Utenti). EXPENSE_CATEGORIES is
 * added as a 7th section because category management is Administrator-only
 * while expense registration itself is Financial-Manager-write — folding
 * the two into one section would require a special case instead of a
 * distinct grant. These 7 map one-for-one onto the PermissionSection enum
 * in prisma/schema.prisma; the two must be kept in sync by hand.
 *
 * Actions: Create/Read/Update/Delete, independent booleans rather than a
 * ranked level — granting Delete without Read is possible (unusual, not
 * blocked), matching what a real permissions screen is expected to allow.
 *
 * Two deliberate deviations from a literal SDD reading, both carried over
 * from the previous hardcoded matrix and now expressed as seed data instead
 * of code:
 *   1. The SDD's own RBAC table gives CEO and Administrator only READ on
 *      Vendite/Magazzino, but the POST /api/sales precondition (SDD section
 *      2.3) explicitly allows "Responsabile produzione (o CEO/Amministratore)"
 *      to register a sale — the seed grants CEO and Administrator
 *      canCreate on SALES_STOCK, following the more specific statement.
 *   2. The Administrator is a superuser (explicit request): full CRUD on
 *      every section except AUDIT_LOG, which stays read-only for every
 *      role including the Administrator — it is an append-only trail
 *      written automatically by every other action, never edited directly,
 *      so there is no write capability to grant in the first place.
 */

import "server-only";
import { prisma } from "@/lib/db";
import type { Role } from "@prisma/client";
import {
  RESOURCES,
  ACTIONS,
  ACCESS_LEVELS,
  ROLES,
  ROLE_LABELS,
  RESOURCE_LABELS,
  NAV_ITEMS,
  type Resource,
  type Action,
  type AccessLevel,
  type NavItem,
  type PermissionGrant,
  type PermissionMatrix,
} from "@/lib/auth/permissions.constants";

export {
  RESOURCES,
  ACTIONS,
  ACCESS_LEVELS,
  ROLES,
  ROLE_LABELS,
  RESOURCE_LABELS,
  type Resource,
  type Action,
  type AccessLevel,
  type NavItem,
  type PermissionGrant,
  type PermissionMatrix,
};

const ACTION_FIELD = {
  CREATE: "canCreate",
  READ: "canRead",
  UPDATE: "canUpdate",
  DELETE: "canDelete",
} as const;

/**
 * True if `role` has the given `action` on `resource`, per the current
 * database grant. A missing (role, resource) row (should not happen once
 * seeded, but a corrupted/partial seed must fail closed, not open) is
 * treated as no access at all.
 */
export async function can(role: Role, resource: Resource, action: Action): Promise<boolean> {
  const grant = await prisma.rolePermission.findUnique({
    where: { role_section: { role, section: resource } },
  });
  if (!grant) return false;
  return grant[ACTION_FIELD[action]];
}

/**
 * Back-compat helper for call sites still expressed in terms of "READ"/
 * "WRITE" rather than a specific CRUD action. Prefer can() with an explicit
 * Action in new code — this exists so the migration from the old
 * AccessLevel-based API didn't require rewriting every call site in the
 * same change as the schema/storage migration.
 */
export async function canLevel(role: Role, resource: Resource, level: AccessLevel): Promise<boolean> {
  if (level === "NONE") return true;
  if (level === "READ") return can(role, resource, "READ");
  const [create, update, del] = await Promise.all([
    can(role, resource, "CREATE"),
    can(role, resource, "UPDATE"),
    can(role, resource, "DELETE"),
  ]);
  return create || update || del;
}

/** Loads the full matrix in one query, for the /users/permissions editor. */
export async function loadPermissionMatrix(): Promise<PermissionMatrix> {
  const rows = await prisma.rolePermission.findMany();
  const byRoleSection = new Map(rows.map((r) => [`${r.role}:${r.section}`, r]));

  const matrix = {} as PermissionMatrix;
  for (const role of ROLES) {
    matrix[role] = {} as Record<Resource, PermissionGrant>;
    for (const resource of RESOURCES) {
      const row = byRoleSection.get(`${role}:${resource}`);
      matrix[role][resource] = {
        CREATE: row?.canCreate ?? false,
        READ: row?.canRead ?? false,
        UPDATE: row?.canUpdate ?? false,
        DELETE: row?.canDelete ?? false,
      };
    }
  }
  return matrix;
}

/**
 * Upserts one (role, section) grant. Used by the permissions editor's save
 * action — one call per edited cell, each independently atomic, so a
 * partial save (network drop mid-edit) never corrupts an unrelated cell.
 */
export async function setPermissionGrant(
  role: Role,
  resource: Resource,
  grant: PermissionGrant,
): Promise<void> {
  await prisma.rolePermission.upsert({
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

/** Nav items a role may at least READ, in the fixed order declared in permissions.constants.ts. */
export async function navItemsFor(role: Role): Promise<NavItem[]> {
  const results = await Promise.all(NAV_ITEMS.map((item) => can(role, item.resource, "READ")));
  return NAV_ITEMS.filter((_, i) => results[i]);
}
