import { NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/auth/guard";
import { withApiAuth } from "@/lib/auth/with-api-auth";
import { getStatsSummary } from "@/server/statistics";
import { parseIsoDateStrict } from "@/lib/format/date";

/**
 * RF-21: CEO, Financial Manager, Administrator, Italy Supervisor may read;
 * Production Manager is denied. Optional ?from=yyyy-mm-dd&to=yyyy-mm-dd —
 * a documented extension beyond the SDD's parameterless endpoint; omitting
 * both reproduces the original all-time total exactly. An unparseable date
 * is a 400, not silently ignored, so a malformed filter never masquerades
 * as "no filter".
 */
export const GET = withApiAuth(async (request: Request) => {
  await requireApiPermission("STATISTICS", "READ");

  const url = new URL(request.url);
  const fromRaw = url.searchParams.get("from");
  const toRaw = url.searchParams.get("to");

  const from = fromRaw ? parseIsoDateStrict(fromRaw) : null;
  if (fromRaw && !from) {
    return NextResponse.json({ formErrors: ["Invalid 'from' date"], fieldErrors: {} }, { status: 400 });
  }
  const to = toRaw ? parseIsoDateStrict(toRaw) : null;
  if (toRaw && !to) {
    return NextResponse.json({ formErrors: ["Invalid 'to' date"], fieldErrors: {} }, { status: 400 });
  }

  const summary = await getStatsSummary({ from: from ?? undefined, to: to ?? undefined });
  return NextResponse.json(summary);
});
