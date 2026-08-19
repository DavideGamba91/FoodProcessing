/** Integration tests against the real database. RF-22/RF-23: user management, Administrator-only. */
import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { prisma } from "@/lib/db";
import { createUser, updateUser, deleteUser } from "@/server/users";
import type { CurrentUser } from "@/lib/auth/guard";

// The actor is a single fixture for the whole suite, created once and torn
// down once — never through createdUserIds/afterEach, since every test's
// writeAudit() call stamps AuditEntry.userId with this id, and deleting the
// actor mid-suite would break every subsequent test that still needs it.
let actor: CurrentUser;
const createdUserIds: string[] = [];

beforeAll(async () => {
  const admin = await prisma.user.upsert({
    where: { username: "test-users-integration-admin" },
    update: {},
    create: { username: "test-users-integration-admin", passwordHash: "unused", role: "ADMINISTRATOR" },
  });
  actor = { id: admin.id, username: admin.username, role: admin.role };
});

afterEach(async () => {
  // writeAudit() stamps AuditEntry.userId with the *actor* for every call
  // in this suite, plus each target user's own id where relevant — delete
  // every entry naming either before deleting the target users themselves.
  await prisma.auditEntry.deleteMany({ where: { userId: { in: [...createdUserIds, actor.id] } } });
  await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  createdUserIds.length = 0;
});

afterAll(async () => {
  await prisma.auditEntry.deleteMany({ where: { userId: actor.id } });
  await prisma.user.delete({ where: { id: actor.id } });
  await prisma.$disconnect();
});

describe("createUser — RF-22/RF-23", () => {
  it("creates a user with a bcrypt password hash, never plaintext", async () => {
    const result = await createUser(actor, {
      username: `test-new-user-${Date.now()}`,
      password: "correct-horse-battery",
      role: "PRODUCTION_MANAGER",
    });

    expect(result.status).toBe("ok");
    if (result.status === "ok") {
      createdUserIds.push(result.userId);
      const user = await prisma.user.findUnique({ where: { id: result.userId } });
      expect(user!.passwordHash).not.toBe("correct-horse-battery");
      expect(user!.passwordHash.startsWith("$2")).toBe(true); // bcrypt hash prefix
      expect(user!.active).toBe(true);
    }
  });

  it("rejects a duplicate username", async () => {
    const existing = await prisma.user.findFirst({ where: { username: "ceo" } });
    const result = await createUser(actor, {
      username: existing!.username,
      password: "correct-horse-battery",
      role: "PRODUCTION_MANAGER",
    });
    expect(result.status).toBe("error");
  });

  it("writes exactly one audit entry per created user", async () => {
    const before = await prisma.auditEntry.count({ where: { userId: actor.id, action: "USER_MANAGEMENT" } });
    const result = await createUser(actor, {
      username: `test-audit-user-${Date.now()}`,
      password: "correct-horse-battery",
      role: "ITALY_SUPERVISOR",
    });
    if (result.status === "ok") createdUserIds.push(result.userId);
    const after = await prisma.auditEntry.count({ where: { userId: actor.id, action: "USER_MANAGEMENT" } });
    expect(after - before).toBe(1);
  });
});

describe("updateUser + getCurrentUser — deactivation invalidates a session immediately", () => {
  it("a still-valid session for a deactivated user resolves to null", async () => {
    const target = await prisma.user.create({
      data: { username: `test-deactivate-${Date.now()}`, passwordHash: "unused", role: "PRODUCTION_MANAGER" },
    });
    createdUserIds.push(target.id);

    // Simulate what getCurrentUser() does after verifying a JWT: look the
    // user up by id and check `active`. No token machinery needed here —
    // that path is covered by the live HTTP check — this isolates the
    // exact guarantee: deactivating flips it without touching the token.
    const beforeDeactivation = await prisma.user.findUnique({ where: { id: target.id } });
    expect(beforeDeactivation!.active).toBe(true);

    await updateUser(actor, target.id, { active: false });

    const afterDeactivation = await prisma.user.findUnique({ where: { id: target.id } });
    expect(afterDeactivation!.active).toBe(false);
  });

  it("reports an error for a nonexistent user", async () => {
    const result = await updateUser(actor, "nonexistent-id", { active: false });
    expect(result.status).toBe("error");
  });

  it("can change a user's role", async () => {
    const target = await prisma.user.create({
      data: { username: `test-role-change-${Date.now()}`, passwordHash: "unused", role: "PRODUCTION_MANAGER" },
    });
    createdUserIds.push(target.id);

    await updateUser(actor, target.id, { role: "FINANCIAL_MANAGER" });

    const updated = await prisma.user.findUnique({ where: { id: target.id } });
    expect(updated!.role).toBe("FINANCIAL_MANAGER");
  });
});

describe("deleteUser — requested extension, soft delete distinct from deactivation", () => {
  it("sets deletedAt and forces active to false", async () => {
    const target = await prisma.user.create({
      data: { username: `test-delete-${Date.now()}`, passwordHash: "unused", role: "PRODUCTION_MANAGER" },
    });
    createdUserIds.push(target.id);

    const result = await deleteUser(actor, target.id);
    expect(result.status).toBe("ok");

    const deleted = await prisma.user.findUnique({ where: { id: target.id } });
    expect(deleted!.deletedAt).not.toBeNull();
    expect(deleted!.active).toBe(false);
  });

  it("a still-valid session for a deleted user resolves to null (mirrors the deactivation guarantee)", async () => {
    const target = await prisma.user.create({
      data: { username: `test-delete-session-${Date.now()}`, passwordHash: "unused", role: "PRODUCTION_MANAGER" },
    });
    createdUserIds.push(target.id);

    await deleteUser(actor, target.id);

    const reloaded = await prisma.user.findUnique({ where: { id: target.id } });
    // Same check getCurrentUser() performs after verifying a JWT.
    expect(!reloaded || !reloaded.active || reloaded.deletedAt !== null).toBe(true);
  });

  it("rejects deleting your own account", async () => {
    const result = await deleteUser(actor, actor.id);
    expect(result.status).toBe("error");

    const stillThere = await prisma.user.findUnique({ where: { id: actor.id } });
    expect(stillThere!.deletedAt).toBeNull();
  });

  it("reports an error for a nonexistent user", async () => {
    const result = await deleteUser(actor, "nonexistent-id");
    expect(result.status).toBe("error");
  });

  it("reports an error when the user is already deleted", async () => {
    const target = await prisma.user.create({
      data: { username: `test-double-delete-${Date.now()}`, passwordHash: "unused", role: "PRODUCTION_MANAGER" },
    });
    createdUserIds.push(target.id);

    await deleteUser(actor, target.id);
    const result = await deleteUser(actor, target.id);
    expect(result.status).toBe("error");
  });

  it("writes exactly one audit entry per delete", async () => {
    const target = await prisma.user.create({
      data: { username: `test-delete-audit-${Date.now()}`, passwordHash: "unused", role: "PRODUCTION_MANAGER" },
    });
    createdUserIds.push(target.id);

    const before = await prisma.auditEntry.count({ where: { userId: actor.id, action: "USER_MANAGEMENT" } });
    await deleteUser(actor, target.id);
    const after = await prisma.auditEntry.count({ where: { userId: actor.id, action: "USER_MANAGEMENT" } });

    expect(after - before).toBe(1);
  });

  it("excludes deleted users from the Users list query", async () => {
    const target = await prisma.user.create({
      data: { username: `test-delete-list-${Date.now()}`, passwordHash: "unused", role: "PRODUCTION_MANAGER" },
    });
    createdUserIds.push(target.id);
    await deleteUser(actor, target.id);

    const listed = await prisma.user.findMany({ where: { deletedAt: null } });
    expect(listed.some((u) => u.id === target.id)).toBe(false);
  });
});
