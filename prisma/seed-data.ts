/**
 * Seed data shared by the development seed (`prisma/seed.ts`) and the
 * production bootstrap (`prisma/seed-production.ts`).
 *
 * These two constants live here, rather than in either script, because both
 * are required for the application to function *at all* in any environment:
 * `can()` / `canLevel()` in src/lib/auth/permissions.ts read RolePermission
 * from the database, so a migrated-but-ungranted database redirects every
 * page to /forbidden. Defining them once is what stops a change landing in
 * development while production keeps the old grid.
 *
 * Deliberately free of side effects: it imports only types and enum values
 * from the generated client, never instantiates one, and takes the client as
 * a parameter so callers do not open a second connection pool.
 */
import type { PrismaClient } from "@prisma/client";
import { Role, PermissionSection } from "@prisma/client";

export interface Grant {
  canCreate?: boolean;
  canRead?: boolean;
  canUpdate?: boolean;
  canDelete?: boolean;
}


/**
 * The starting CRUD matrix, carrying forward every decision already
 * documented in the (now retired) hardcoded src/lib/auth/permissions.ts
 * table, translated from the old NONE/READ/WRITE levels:
 *   - WRITE on a section that only ever creates new records (Price List's
 *     product creation, Sales/Stock's sale+load registration, Expenses'
 *     registration, Users' creation) becomes canCreate: true, canRead: true.
 *   - WRITE on a section with an edit flow (Customers' edit page, price
 *     edits, category deactivation, user role/active changes) additionally
 *     sets canUpdate: true.
 *   - READ-only stays canRead: true only.
 *   - New per this feature request: Administrator and Financial Manager
 *     both get canDelete: true on EXPENSES (expense deletion did not exist
 *     before this seed).
 *   - The Administrator is a superuser: full CRUD on every section except
 *     AUDIT_LOG (append-only, no write capability exists for any role).
 *   - CEO and Administrator both have canCreate on SALES_STOCK — the
 *     resolved SDD contradiction (section 2.3 permits CEO/Admin to
 *     register a sale, overriding section 3's stricter READ-only table).
 */
export const PERMISSION_MATRIX: Record<Role, Partial<Record<PermissionSection, Grant>>> = {
  CEO: {
    // canDelete: only a product never sold can actually be removed
    // (deleteProduct() enforces this) — the grant is what lets the role
    // attempt it at all, not a bypass of that rule.
    PRICE_LIST: { canCreate: true, canRead: true, canUpdate: true, canDelete: true },
    SALES_STOCK: { canCreate: true, canRead: true, canUpdate: true, canDelete: true },
    EXPENSES: { canRead: true },
    EXPENSE_CATEGORIES: { canRead: true },
    STATISTICS: { canRead: true },
    AUDIT_LOG: {},
    USERS: {},
  },
  ADMINISTRATOR: {
    PRICE_LIST: { canCreate: true, canRead: true, canUpdate: true, canDelete: true },
    SALES_STOCK: { canCreate: true, canRead: true, canUpdate: true, canDelete: true },
    EXPENSES: { canCreate: true, canRead: true, canUpdate: true, canDelete: true },
    EXPENSE_CATEGORIES: { canCreate: true, canRead: true, canUpdate: true },
    // Superuser: canUpdate is a no-op beyond canRead (Statistics has no
    // editable fields), set anyway so the matrix is internally consistent
    // — "superuser" means write capability everywhere one exists, not
    // write-except-where-it-happens-not-to-matter.
    STATISTICS: { canRead: true, canUpdate: true },
    AUDIT_LOG: { canRead: true },
    USERS: { canCreate: true, canRead: true, canUpdate: true },
  },
  FINANCIAL_MANAGER: {
    PRICE_LIST: { canRead: true },
    SALES_STOCK: { canRead: true },
    EXPENSES: { canCreate: true, canRead: true, canUpdate: true, canDelete: true },
    EXPENSE_CATEGORIES: { canRead: true },
    STATISTICS: { canRead: true },
    AUDIT_LOG: {},
    USERS: {},
  },
  PRODUCTION_MANAGER: {
    PRICE_LIST: { canRead: true },
    // Requested extension: Customers/Sales/Stock records can be edited or
    // deleted — Production Manager is the role that registers them in the
    // first place, so it also gets canUpdate/canDelete on the same
    // SALES_STOCK section.
    SALES_STOCK: { canCreate: true, canRead: true, canUpdate: true, canDelete: true },
    EXPENSES: {},
    EXPENSE_CATEGORIES: { canRead: true },
    STATISTICS: {},
    AUDIT_LOG: {},
    USERS: {},
  },
  ITALY_SUPERVISOR: {
    PRICE_LIST: { canRead: true },
    SALES_STOCK: { canRead: true },
    EXPENSES: { canRead: true },
    EXPENSE_CATEGORIES: { canRead: true },
    STATISTICS: { canRead: true },
    AUDIT_LOG: {},
    USERS: {},
  },
};

/** SDD: Materie prime, Imballaggi, Stipendi, Utenze, Manutenzione, Altro. */
export const EXPENSE_CATEGORIES = [
  "Raw materials",
  "Packaging",
  "Salaries",
  "Utilities",
  "Maintenance",
  "Other",
];

/**
 * Upserts the six expense categories. Idempotent: re-running reactivates a
 * category an Administrator had deactivated, but never duplicates one.
 */
export async function applyExpenseCategories(prisma: PrismaClient): Promise<number> {
  for (const name of EXPENSE_CATEGORIES) {
    await prisma.expenseCategory.upsert({
      where: { name },
      update: { active: true },
      create: { name, active: true },
    });
  }
  return EXPENSE_CATEGORIES.length;
}

/** Starting set of product categories, grouping the seeded PRODUCTS in prisma/seed.ts. */
export const PRODUCT_CATEGORIES = ["Cheese", "Dairy", "Uncategorized"];

/**
 * Upserts the product categories. Idempotent, same shape as
 * applyExpenseCategories(). "Uncategorized" is also created here (in
 * addition to the fixed row the add-category migration inserted directly)
 * so a from-scratch `prisma migrate deploy` + `prisma db seed` on a fresh
 * database ends up with the same category set either way.
 */
export async function applyProductCategories(prisma: PrismaClient): Promise<number> {
  for (const name of PRODUCT_CATEGORIES) {
    await prisma.productCategory.upsert({
      where: { name },
      update: { active: true },
      create: { name, active: true },
    });
  }
  return PRODUCT_CATEGORIES.length;
}

/**
 * Writes one RolePermission row per (role, section) pair — the full grid, so
 * every lookup in can()/canLevel() finds a row rather than falling through to
 * a denial. A section absent from a role's matrix entry is an explicit
 * all-false grant, not an omission.
 *
 * Overwrites any runtime edits made via /users/permissions back to these
 * defaults, which is why the production bootstrap only calls this against an
 * empty table unless explicitly forced.
 */
export async function applyPermissionMatrix(prisma: PrismaClient): Promise<number> {
  let grantCount = 0;
  for (const role of Object.values(Role)) {
    for (const section of Object.values(PermissionSection)) {
      const grant = PERMISSION_MATRIX[role][section] ?? {};
      await prisma.rolePermission.upsert({
        where: { role_section: { role, section } },
        update: {
          canCreate: grant.canCreate ?? false,
          canRead: grant.canRead ?? false,
          canUpdate: grant.canUpdate ?? false,
          canDelete: grant.canDelete ?? false,
        },
        create: {
          role,
          section,
          canCreate: grant.canCreate ?? false,
          canRead: grant.canRead ?? false,
          canUpdate: grant.canUpdate ?? false,
          canDelete: grant.canDelete ?? false,
        },
      });
      grantCount++;
    }
  }
  return grantCount;
}
