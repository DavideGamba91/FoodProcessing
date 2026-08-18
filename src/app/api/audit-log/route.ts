import { NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/auth/guard";
import { withApiAuth } from "@/lib/auth/with-api-auth";
import { listAuditLog } from "@/server/audit-log";

/** RF-24: Administrator only — every other role, including CEO, is denied. */
export const GET = withApiAuth(async (request: Request) => {
  await requireApiPermission("AUDIT_LOG", "READ");

  const url = new URL(request.url);
  const entries = await listAuditLog({
    from: url.searchParams.get("from") ?? undefined,
    to: url.searchParams.get("to") ?? undefined,
    userId: url.searchParams.get("userId") ?? undefined,
  });

  return NextResponse.json({ entries });
});
