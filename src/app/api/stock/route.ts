import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiPermission } from "@/lib/auth/guard";
import { withApiAuth } from "@/lib/auth/with-api-auth";

/** RF-15: current value only — no history is ever exposed here. */
export const GET = withApiAuth(async () => {
  await requireApiPermission("SALES_STOCK", "READ");

  const stock = await prisma.stock.findMany({
    include: { product: true },
    orderBy: { product: { name: "asc" } },
  });

  return NextResponse.json({ stock });
});
