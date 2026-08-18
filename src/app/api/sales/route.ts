import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiPermission, requireApiAction } from "@/lib/auth/guard";
import { withApiAuth } from "@/lib/auth/with-api-auth";
import { createSaleSchema } from "@/lib/sales/schema";
import { createSale, InsufficientStockError } from "@/server/sales";
import { fieldErrorsFromZod } from "@/lib/errors";

/**
 * GET /api/sales — optional date range + customer filters (SDD section 2.3
 * says "filtri opzionali (data, cliente)" without specifying single date vs
 * range; a range is the more useful superset and a single date is its
 * degenerate case).
 */
export const GET = withApiAuth(async (request: Request) => {
  await requireApiPermission("SALES_STOCK", "READ");

  const url = new URL(request.url);
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  const customerId = url.searchParams.get("customerId");

  const sales = await prisma.sale.findMany({
    where: {
      ...(from || to
        ? {
            saleDate: {
              ...(from ? { gte: new Date(from) } : {}),
              ...(to ? { lte: new Date(to) } : {}),
            },
          }
        : {}),
      ...(customerId ? { customerId } : {}),
    },
    include: { customer: true },
    orderBy: { saleDate: "desc" },
  });

  return NextResponse.json({ sales });
});

/**
 * POST /api/sales — RF-04 through RF-12, RF-25. All validation runs before
 * the atomic write; on failure, the complete set of field errors is
 * returned in one response (RF-12) and nothing is persisted.
 */
export const POST = withApiAuth(async (request: Request) => {
  const user = await requireApiAction("SALES_STOCK", "CREATE");

  const body = await request.json().catch(() => null);
  const parsed = createSaleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(fieldErrorsFromZod(parsed.error), { status: 400 });
  }

  let result;
  try {
    result = await createSale(user, parsed.data);
  } catch (error) {
    if (error instanceof InsufficientStockError) {
      return NextResponse.json({ formErrors: [error.message], fieldErrors: {} }, { status: 409 });
    }
    throw error;
  }

  if (result.status === "error") {
    return NextResponse.json(result, { status: 400 });
  }

  return NextResponse.json({ saleId: result.saleId }, { status: 201 });
});
