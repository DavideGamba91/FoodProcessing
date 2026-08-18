/** Integration tests against the real database. RF-24: 90-day retention, purged automatically. */
import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { prisma } from "@/lib/db";
import { writeAudit, purgeExpiredAuditLog } from "@/lib/audit";
import { listAuditLog } from "@/server/audit-log";

let testUserId: string;
const createdEntryIds: string[] = [];

beforeAll(async () => {
  const user = await prisma.user.upsert({
    where: { username: "test-audit-integration" },
    update: {},
    create: { username: "test-audit-integration", passwordHash: "unused", role: "ADMINISTRATOR" },
  });
  testUserId = user.id;
});

afterEach(async () => {
  await prisma.auditEntry.deleteMany({ where: { id: { in: createdEntryIds } } });
  createdEntryIds.length = 0;
});

afterAll(async () => {
  await prisma.auditEntry.deleteMany({ where: { userId: testUserId } });
  await prisma.user.delete({ where: { id: testUserId } });
  await prisma.$disconnect();
});

describe("writeAudit — RF-24", () => {
  it("creates exactly one entry per call", async () => {
    const before = await prisma.auditEntry.count({ where: { userId: testUserId } });
    await prisma.$transaction((tx) =>
      writeAudit(tx, { userId: testUserId, action: "USER_MANAGEMENT", entityRef: "Test entry" }),
    );
    const after = await prisma.auditEntry.count({ where: { userId: testUserId } });
    expect(after - before).toBe(1);

    const entries = await prisma.auditEntry.findMany({ where: { userId: testUserId }, orderBy: { timestamp: "desc" }, take: 1 });
    createdEntryIds.push(entries[0]!.id);
  });

  it("purges entries older than 90 days on every write", async () => {
    // Manufacture a stale entry directly (writeAudit always stamps "now",
    // so an old timestamp must be backdated after the fact).
    const stale = await prisma.auditEntry.create({
      data: {
        userId: testUserId,
        action: "USER_MANAGEMENT",
        entityRef: "Stale entry",
        timestamp: new Date(Date.now() - 91 * 24 * 60 * 60 * 1000),
      },
    });

    await prisma.$transaction((tx) =>
      writeAudit(tx, { userId: testUserId, action: "USER_MANAGEMENT", entityRef: "Fresh entry" }),
    );

    const staleStillExists = await prisma.auditEntry.findUnique({ where: { id: stale.id } });
    expect(staleStillExists).toBeNull();

    const fresh = await prisma.auditEntry.findFirst({
      where: { userId: testUserId, entityRef: "Fresh entry" },
    });
    expect(fresh).not.toBeNull();
    createdEntryIds.push(fresh!.id);
  });

  it("keeps an entry exactly at the 90-day boundary minus one second (not yet expired)", async () => {
    const almostStale = await prisma.auditEntry.create({
      data: {
        userId: testUserId,
        action: "USER_MANAGEMENT",
        entityRef: "Almost stale entry",
        timestamp: new Date(Date.now() - (90 * 24 * 60 * 60 * 1000 - 1000)),
      },
    });
    createdEntryIds.push(almostStale.id);

    await prisma.$transaction((tx) => purgeExpiredAuditLog(tx));

    const stillThere = await prisma.auditEntry.findUnique({ where: { id: almostStale.id } });
    expect(stillThere).not.toBeNull();
  });
});

describe("listAuditLog — RF-24 purge-on-read", () => {
  it("never returns an entry older than 90 days, even without a recent write", async () => {
    const stale = await prisma.auditEntry.create({
      data: {
        userId: testUserId,
        action: "USER_MANAGEMENT",
        entityRef: "Stale read-path entry",
        timestamp: new Date(Date.now() - 100 * 24 * 60 * 60 * 1000),
      },
    });

    const entries = await listAuditLog({ userId: testUserId });
    expect(entries.some((e) => e.id === stale.id)).toBe(false);

    const stillInDb = await prisma.auditEntry.findUnique({ where: { id: stale.id } });
    expect(stillInDb).toBeNull();
  });

  it("filters by userId", async () => {
    const entry = await prisma.auditEntry.create({
      data: { userId: testUserId, action: "USER_MANAGEMENT", entityRef: "Filter test entry" },
    });
    createdEntryIds.push(entry.id);

    const entries = await listAuditLog({ userId: testUserId });
    expect(entries.every((e) => e.userId === testUserId)).toBe(true);
    expect(entries.some((e) => e.id === entry.id)).toBe(true);
  });
});
