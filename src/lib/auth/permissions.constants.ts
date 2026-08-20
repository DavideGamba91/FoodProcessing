/**
 * Pure, server-independent RBAC metadata — sections, actions, role/section
 * display labels, and the nav item list. No Prisma import, no
 * "server-only" marker, so this file is safe to import from a "use client"
 * component (e.g. the permissions editor's grid form needs RESOURCES,
 * ACTIONS and the labels to render its table, without needing the actual
 * database-backed grant lookups in permissions.ts).
 *
 * permissions.ts re-exports everything here for existing server-side
 * importers, so most call sites only ever need one import path.
 */

import type { Role } from "@prisma/client";

export const RESOURCES = [
  "PRICE_LIST",
  "SALES_STOCK",
  "EXPENSES",
  "EXPENSE_CATEGORIES",
  "STATISTICS",
  "AUDIT_LOG",
  "USERS",
] as const;

export type Resource = (typeof RESOURCES)[number];

/** The four independent CRUD actions a grant can cover. */
export const ACTIONS = ["CREATE", "READ", "UPDATE", "DELETE"] as const;
export type Action = (typeof ACTIONS)[number];

/**
 * Kept for call sites migrated before the CRUD split: "READ" maps to the
 * canRead flag, "WRITE" is satisfied by canCreate OR canUpdate OR
 * canDelete (any write-shaped capability), matching the old WRITE-implies-
 * a-write-operation semantics. New call sites should prefer the specific
 * Action instead of this compatibility level.
 */
export const ACCESS_LEVELS = ["NONE", "READ", "WRITE"] as const;
export type AccessLevel = (typeof ACCESS_LEVELS)[number];

export const ROLES: Role[] = [
  "CEO",
  "ADMINISTRATOR",
  "FINANCIAL_MANAGER",
  "PRODUCTION_MANAGER",
  "ITALY_SUPERVISOR",
];

/** EN-US display labels — the SDD's role names are Italian; the UI is not. */
export const ROLE_LABELS: Record<Role, string> = {
  CEO: "CEO",
  ADMINISTRATOR: "System Administrator",
  FINANCIAL_MANAGER: "Financial Manager",
  PRODUCTION_MANAGER: "Production Manager",
  ITALY_SUPERVISOR: "Italy Supervisor",
};

/** EN-US display labels for the 7 sections, used by the permissions editor. */
export const RESOURCE_LABELS: Record<Resource, string> = {
  PRICE_LIST: "Price List",
  SALES_STOCK: "Sales / Stock",
  EXPENSES: "Expenses",
  EXPENSE_CATEGORIES: "Expense Categories",
  STATISTICS: "Statistics",
  AUDIT_LOG: "Audit Log",
  USERS: "Users",
};

export interface NavItem {
  href: string;
  label: string;
  resource: Resource;
}

/**
 * The full set of navigable areas, each tagged with the resource that gates
 * it. navItemsFor() in permissions.ts filters this list rather than each
 * caller hand-checking a grant, so a new nav entry cannot be added without
 * declaring its permission.
 *
 * EXPENSE_CATEGORIES deliberately has no entry here: category admin is
 * reached from within the Expenses page, not from the sidebar.
 */
export const NAV_ITEMS: NavItem[] = [
  { href: "/price-list", label: "Price List", resource: "PRICE_LIST" },
  { href: "/customers", label: "Customers", resource: "SALES_STOCK" },
  { href: "/sales", label: "Sales", resource: "SALES_STOCK" },
  { href: "/stock", label: "Finished goods stock", resource: "SALES_STOCK" },
  { href: "/expenses", label: "Expenses", resource: "EXPENSES" },
  { href: "/statistics", label: "Statistics", resource: "STATISTICS" },
  { href: "/audit-log", label: "Audit Log", resource: "AUDIT_LOG" },
  { href: "/users", label: "Users", resource: "USERS" },
];

/** All four grants for a role, across every section — the shape the permissions editor reads/writes. */
export type PermissionGrant = Record<Action, boolean>;
export type PermissionMatrix = Record<Role, Record<Resource, PermissionGrant>>;
