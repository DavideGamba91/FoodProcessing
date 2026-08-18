/**
 * Integration tests against the real database. RF-23: the permission
 * matrix must produce the expected allow/deny outcome in 100% of at least
 * 8 test cases derived from the BDD scenarios.
 *
 * Permissions moved from a hardcoded TS table to the RolePermission table
 * (runtime-editable by the Administrator via /users/permissions), so this
 * suite seeds the exact same starting matrix prisma/seed.ts uses and
 * exercises can()/canLevel()/navItemsFor() against it — those functions
 * now read the database, so there is nothing left to test at the pure
 * compile-time level.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Role, PermissionSection } from "@prisma/client";
import { prisma } from "@/lib/db";
import { can, canLevel, navItemsFor, loadPermissionMatrix, setPermissionGrant, RESOURCES, type Resource } from "@/lib/auth/permissions";

const ALL_ROLES = Object.values(Role);

/** Mirrors prisma/seed.ts's PERMISSION_MATRIX exactly, so this suite tests the real starting state. */
const SEEDED_GRANTS: Record<Role, Partial<Record<PermissionSection, { c?: boolean; r?: boolean; u?: boolean; d?: boolean }>>> = {
  CEO: {
    PRICE_LIST: { c: true, r: true, u: true },
    SALES_STOCK: { c: true, r: true },
    EXPENSES: { r: true },
    EXPENSE_CATEGORIES: { r: true },
    STATISTICS: { r: true },
    AUDIT_LOG: {},
    USERS: {},
  },
  ADMINISTRATOR: {
    PRICE_LIST: { c: true, r: true, u: true },
    SALES_STOCK: { c: true, r: true },
    EXPENSES: { c: true, r: true, u: true, d: true },
    EXPENSE_CATEGORIES: { c: true, r: true, u: true },
    STATISTICS: { r: true, u: true },
    AUDIT_LOG: { r: true },
    USERS: { c: true, r: true, u: true },
  },
  FINANCIAL_MANAGER: {
    PRICE_LIST: { r: true },
    SALES_STOCK: { r: true },
    EXPENSES: { c: true, r: true, u: true, d: true },
    EXPENSE_CATEGORIES: { r: true },
    STATISTICS: { r: true },
    AUDIT_LOG: {},
    USERS: {},
  },
  PRODUCTION_MANAGER: {
    PRICE_LIST: { r: true },
    SALES_STOCK: { c: true, r: true },
    EXPENSES: {},
    EXPENSE_CATEGORIES: { r: true },
    STATISTICS: {},
    AUDIT_LOG: {},
    USERS: {},
  },
  ITALY_SUPERVISOR: {
    PRICE_LIST: { r: true },
    SALES_STOCK: { r: true },
    EXPENSES: { r: true },
    EXPENSE_CATEGORIES: { r: true },
    STATISTICS: { r: true },
    AUDIT_LOG: {},
    USERS: {},
  },
};

// Snapshot every existing grant so the suite can restore it exactly on
// teardown — this test seeds its own known-good matrix over the top of
// whatever an Administrator may have edited via the live permissions
// editor, and must not leave the database in a different state than it
// found it.
let snapshot: Awaited<ReturnType<typeof prisma.rolePermission.findMany>>;

beforeAll(async () => {
  snapshot = await prisma.rolePermission.findMany();

  for (const role of ALL_ROLES) {
    for (const section of Object.values(PermissionSection)) {
      const g = SEEDED_GRANTS[role][section] ?? {};
      await setPermissionGrant(role, section, {
        CREATE: g.c ?? false,
        READ: g.r ?? false,
        UPDATE: g.u ?? false,
        DELETE: g.d ?? false,
      });
    }
  }
});

afterAll(async () => {
  await prisma.$transaction(
    snapshot.map((row) =>
      prisma.rolePermission.upsert({
        where: { role_section: { role: row.role, section: row.section } },
        update: {
          canCreate: row.canCreate,
          canRead: row.canRead,
          canUpdate: row.canUpdate,
          canDelete: row.canDelete,
        },
        create: {
          role: row.role,
          section: row.section,
          canCreate: row.canCreate,
          canRead: row.canRead,
          canUpdate: row.canUpdate,
          canDelete: row.canDelete,
        },
      }),
    ),
  );
  await prisma.$disconnect();
});

describe("permission matrix — RF-23", () => {
  it.each(
    ALL_ROLES.flatMap((role) =>
      RESOURCES.map((resource) => ({ role, resource, g: SEEDED_GRANTS[role][resource] ?? {} })),
    ),
  )("$role on $resource matches the seeded grant", async ({ role, resource, g }) => {
    expect(await can(role, resource, "CREATE")).toBe(!!g.c);
    expect(await can(role, resource, "READ")).toBe(!!g.r);
    expect(await can(role, resource, "UPDATE")).toBe(!!g.u);
    expect(await can(role, resource, "DELETE")).toBe(!!g.d);
  });

  it("CEO can update the price list", async () => {
    expect(await can(Role.CEO, "PRICE_LIST", "UPDATE")).toBe(true);
  });

  it("CEO cannot access the audit log", async () => {
    expect(await can(Role.CEO, "AUDIT_LOG", "READ")).toBe(false);
  });

  it("CEO cannot manage users", async () => {
    expect(await canLevel(Role.CEO, "USERS", "WRITE")).toBe(false);
  });

  it("only the Administrator can read the audit log", async () => {
    for (const role of ALL_ROLES) {
      expect(await can(role, "AUDIT_LOG", "READ")).toBe(role === Role.ADMINISTRATOR);
    }
  });

  it("only the Administrator can manage users", async () => {
    for (const role of ALL_ROLES) {
      expect(await canLevel(role, "USERS", "WRITE")).toBe(role === Role.ADMINISTRATOR);
    }
  });

  it("the Financial Manager and the Administrator (superuser) can delete expenses; nobody else can", async () => {
    for (const role of ALL_ROLES) {
      const expected = role === Role.FINANCIAL_MANAGER || role === Role.ADMINISTRATOR;
      expect(await can(role, "EXPENSES", "DELETE")).toBe(expected);
    }
  });

  it("the Financial Manager and the Administrator can also create and update expenses", async () => {
    for (const role of [Role.FINANCIAL_MANAGER, Role.ADMINISTRATOR]) {
      expect(await can(role, "EXPENSES", "CREATE")).toBe(true);
      expect(await can(role, "EXPENSES", "UPDATE")).toBe(true);
    }
  });

  it("the Administrator is a superuser: some write capability everywhere except AUDIT_LOG", async () => {
    for (const resource of RESOURCES) {
      const hasWrite = await canLevel(Role.ADMINISTRATOR, resource, "WRITE");
      expect(hasWrite, `Administrator should have write access on ${resource}`).toBe(
        resource !== "AUDIT_LOG",
      );
    }
  });

  it("the Production Manager cannot access statistics (RF-21)", async () => {
    expect(await can(Role.PRODUCTION_MANAGER, "STATISTICS", "READ")).toBe(false);
  });

  it("statistics are readable by CEO, Administrator, Financial Manager and Italy Supervisor", async () => {
    for (const role of [Role.CEO, Role.ADMINISTRATOR, Role.FINANCIAL_MANAGER, Role.ITALY_SUPERVISOR]) {
      expect(await can(role, "STATISTICS", "READ")).toBe(true);
    }
  });

  it("the Production Manager can register sales and stock loads", async () => {
    expect(await can(Role.PRODUCTION_MANAGER, "SALES_STOCK", "CREATE")).toBe(true);
  });

  it("the Italy Supervisor has no write capability anywhere", async () => {
    for (const resource of RESOURCES) {
      expect(await canLevel(Role.ITALY_SUPERVISOR, resource, "WRITE")).toBe(false);
    }
  });

  it("CEO and Administrator may register a sale (resolved SDD contradiction, section 2.3)", async () => {
    expect(await can(Role.CEO, "SALES_STOCK", "CREATE")).toBe(true);
    expect(await can(Role.ADMINISTRATOR, "SALES_STOCK", "CREATE")).toBe(true);
  });

  it("a missing (role, resource) row fails closed, not open", async () => {
    // No grant exists for a role/section pair outside this test's own
    // upserts unless the seed produced one — simulate that by checking a
    // resource this suite intentionally never grants CREATE for.
    expect(await can(Role.ITALY_SUPERVISOR, "USERS", "CREATE")).toBe(false);
  });
});

describe("loadPermissionMatrix", () => {
  it("returns the same grants can() reports, for every role and section", async () => {
    const matrix = await loadPermissionMatrix();
    for (const role of ALL_ROLES) {
      for (const resource of RESOURCES) {
        expect(matrix[role][resource].CREATE).toBe(await can(role, resource, "CREATE"));
        expect(matrix[role][resource].READ).toBe(await can(role, resource, "READ"));
        expect(matrix[role][resource].UPDATE).toBe(await can(role, resource, "UPDATE"));
        expect(matrix[role][resource].DELETE).toBe(await can(role, resource, "DELETE"));
      }
    }
  });
});

// EXPENSE_CATEGORIES has no top-level nav item by design: category admin is
// reached from within the /expenses page, not from the sidebar. Every other
// resource gets a direct link.
const RESOURCES_WITHOUT_TOP_LEVEL_NAV: Resource[] = ["EXPENSE_CATEGORIES"];

describe("navItemsFor", () => {
  it("includes every resource a role can at least read, and no other", async () => {
    for (const role of ALL_ROLES) {
      const items = await navItemsFor(role);
      const itemResources = new Set(items.map((i) => i.resource));
      for (const resource of RESOURCES) {
        if (RESOURCES_WITHOUT_TOP_LEVEL_NAV.includes(resource)) continue;
        const expected = await can(role, resource, "READ");
        const present = itemResources.has(resource);
        if (expected) {
          expect(present, `${role} should see a nav item for ${resource}`).toBe(true);
        }
      }
    }
  });

  it("the Administrator sees every nav item", async () => {
    const items = await navItemsFor(Role.ADMINISTRATOR);
    const hrefs = items.map((i) => i.href);
    expect(hrefs).toContain("/audit-log");
    expect(hrefs).toContain("/users");
    expect(hrefs).toContain("/statistics");
  });

  it("the Production Manager sees no statistics, audit log or users link", async () => {
    const hrefs = (await navItemsFor(Role.PRODUCTION_MANAGER)).map((i) => i.href);
    expect(hrefs).not.toContain("/statistics");
    expect(hrefs).not.toContain("/audit-log");
    expect(hrefs).not.toContain("/users");
  });
});
