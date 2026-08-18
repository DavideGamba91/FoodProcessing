import "server-only";
import { prisma } from "@/lib/db";
import { purgeExpiredAuditLog } from "@/lib/audit";

export interface AuditLogFilters {
  from?: string | undefined;
  to?: string | undefined;
  userId?: string | undefined;
}

/**
 * RF-24: entries older than 90 days must never be served, "without
 * residual trace" per the SDD. writeAudit() already sweeps on every write;
 * this sweep runs again immediately before every read, so a read that
 * happens to land in a quiet period (no writes for a while) still never
 * sees a stale entry.
 */
export async function listAuditLog(filters: AuditLogFilters) {
  await prisma.$transaction((tx) => purgeExpiredAuditLog(tx));

  return prisma.auditEntry.findMany({
    where: {
      ...(filters.userId ? { userId: filters.userId } : {}),
      ...(filters.from || filters.to
        ? {
            timestamp: {
              ...(filters.from ? { gte: new Date(filters.from) } : {}),
              ...(filters.to ? { lte: new Date(filters.to) } : {}),
            },
          }
        : {}),
    },
    include: { user: { select: { username: true } } },
    orderBy: { timestamp: "desc" },
  });
}
