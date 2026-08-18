import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiPermission, requireApiAction } from "@/lib/auth/guard";
import { withApiAuth } from "@/lib/auth/with-api-auth";
import { createSaleSchema } from "@/lib/sales/schema";
import { updateSale, deleteSale, InsufficientStockError } from "@/server/sales";
import { fieldErrorsFromZod } from "@/lib/errors";

/**
 * RF-03: the prices returned here are always the historicised
 * unitPriceApplied on each line — the include below never joins the
 * current ListPrice, so a later price change cannot leak into this view.
 */
export const GET = withApiAuth(async (
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) => {
  await requireApiPermission("SALES_STOCK", "READ");
  const { id } = await params;

  const sale = await prisma.sale.findUnique({
    where: { id },
    include: {
      customer: true,
      lines: { include: { product: true } },
    },
  });

  if (!sale) {
    return NextResponse.json({ formErrors: ["Sale not found"], fieldErrors: {} }, { status: 404 });
  }

  return NextResponse.json({ sale });
});

/**
 * Requested extension beyond the SDD: an authorized role may edit an
 * existing sale. Stock is restored to the sale's pre-edit state and
 * re-validated against the new quantities inside one transaction — see the
 * detailed comment on updateSale() in src/server/sales.ts.
 */
export const PUT = withApiAuth(async (
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) => {
  const user = await requireApiAction("SALES_STOCK", "UPDATE");
  const { id } = await params;

  const body = await request.json().catch(() => null);
  const parsed = createSaleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(fieldErrorsFromZod(parsed.error), { status: 400 });
  }

  let result;
  try {
    result = await updateSale(user, id, parsed.data);
  } catch (error) {
    if (error instanceof InsufficientStockError) {
      return NextResponse.json({ formErrors: [error.message], fieldErrors: {} }, { status: 409 });
    }
    throw error;
  }

  if (result.status === "not_found") {
    return NextResponse.json({ formErrors: ["Sale not found"], fieldErrors: {} }, { status: 404 });
  }
  if (result.status === "error") {
    return NextResponse.json(result, { status: 400 });
  }

  return NextResponse.json({ status: "ok" });
});

/**
 * Requested extension beyond the SDD: an authorized role may delete a sale
 * outright. Each line's quantity is restored to Stock before the sale is
 * removed — see deleteSale() in src/server/sales.ts.
 */
export const DELETE = withApiAuth(async (
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) => {
  const user = await requireApiAction("SALES_STOCK", "DELETE");
  const { id } = await params;

  const result = await deleteSale(user, id);
  if (result.status === "error") {
    return NextResponse.json({ formErrors: [result.message], fieldErrors: {} }, { status: 404 });
  }

  return NextResponse.json(result);
});
