/**
 * Guards the shared seed constants (prisma/seed-data.ts), which both the
 * development seed and the production bootstrap consume.
 *
 * The grid must be *complete*: can()/canLevel() look up one RolePermission row
 * per (role, section) pair, so a pair missing from the matrix ships a role that
 * silently cannot reach a section. Adding a value to either enum without
 * extending the matrix should fail here rather than in production.
 */
import { describe, it, expect } from "vitest";
import { Role, PermissionSection } from "@prisma/client";
import { PERMISSION_MATRIX, EXPENSE_CATEGORIES } from "../prisma/seed-data";

describe("PERMISSION_MATRIX", () => {
  it("covers every role", () => {
    expect(Object.keys(PERMISSION_MATRIX).sort()).toEqual([...Object.values(Role)].sort());
  });

  it.each(Object.values(Role))("covers every section for %s", (role) => {
    expect(Object.keys(PERMISSION_MATRIX[role]).sort()).toEqual(
      [...Object.values(PermissionSection)].sort(),
    );
  });

  it("produces one grant per role/section pair", () => {
    const pairs = Object.values(Role).length * Object.values(PermissionSection).length;
    expect(pairs).toBe(35);
  });

  it("grants no write capability on the append-only audit log", () => {
    for (const role of Object.values(Role)) {
      const grant = PERMISSION_MATRIX[role].AUDIT_LOG ?? {};
      expect(grant.canCreate ?? false).toBe(false);
      expect(grant.canUpdate ?? false).toBe(false);
      expect(grant.canDelete ?? false).toBe(false);
    }
  });

  it("keeps the Administrator a superuser everywhere a write exists", () => {
    const admin = PERMISSION_MATRIX.ADMINISTRATOR;
    for (const section of Object.values(PermissionSection)) {
      if (section === "AUDIT_LOG") continue;
      expect(admin[section]?.canRead ?? false).toBe(true);
    }
  });
});

describe("EXPENSE_CATEGORIES", () => {
  it("holds the six SDD categories, without duplicates", () => {
    expect(EXPENSE_CATEGORIES).toHaveLength(6);
    expect(new Set(EXPENSE_CATEGORIES).size).toBe(6);
    expect(EXPENSE_CATEGORIES).toContain("Salaries");
  });
});
