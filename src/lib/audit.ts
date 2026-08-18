import "server-only";
import type { Prisma, AuditAction } from "@prisma/client";

const RETENTION_DAYS = 90;

function retentionCutoff(): Date {
  const cutoff = new Date();
  cutoff.setUTCDate(cutoff.getUTCDate() - RETENTION_DAYS);
  return cutoff;
}

/**
 * RF-24: every create/update on the price list, sales, stock and expenses
 * writes exactly one audit entry, and entries older than 90 days are
 * deleted automatically. There is no scheduler in this stack, so the sweep
 * runs inline: once here (on every write) and once in purgeExpiredAuditLog
 * (called before every audit-log read). Between the two, no entry survives
 * past 90 days regardless of write/read frequency.
 *
 * Must be called with the same transaction client as the write it records,
 * so the audit entry is never created without the operation it describes
 * actually having committed (RF-25).
 */
export async function writeAudit(
  tx: Prisma.TransactionClient,
  params: { userId: string; action: AuditAction; entityRef: string },
): Promise<void> {
  await tx.auditEntry.create({
    data: {
      userId: params.userId,
      action: params.action,
      entityRef: params.entityRef,
    },
  });
  await tx.auditEntry.deleteMany({
    where: { timestamp: { lt: retentionCutoff() } },
  });
}

/** Called before serving GET /api/audit-log, so a stale entry is never returned. */
export async function purgeExpiredAuditLog(tx: Prisma.TransactionClient): Promise<void> {
  await tx.auditEntry.deleteMany({
    where: { timestamp: { lt: retentionCutoff() } },
  });
}
