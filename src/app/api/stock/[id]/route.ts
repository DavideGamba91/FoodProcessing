import { NextResponse } from "next/server";
import { requireApiAction } from "@/lib/auth/guard";
import { withApiAuth } from "@/lib/auth/with-api-auth";
import { z } from "zod";
import { adjustStock } from "@/server/stock";
import { fieldErrorsFromZod } from "@/lib/errors";

const adjustBodySchema = z.object({ newQuantity: z.string().trim().min(1) });

/**
 * Requested extension beyond the SDD: an authorized role can directly
 * correct a product's current stock quantity. `[id]` here is the
 * productId — Stock has no id of its own (one row per product, keyed by
 * productId), so this route addresses the product the same way
 * /api/products/[id]/prices does.
 */
export const PUT = withApiAuth(async (
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) => {
  const user = await requireApiAction("SALES_STOCK", "UPDATE");
  const { id: productId } = await params;

  const body = await request.json().catch(() => null);
  const parsed = adjustBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(fieldErrorsFromZod(parsed.error), { status: 400 });
  }

  const result = await adjustStock(user, { productId, newQuantity: parsed.data.newQuantity });
  if (result.status === "error") {
    const status = result.message === "Product not found" ? 404 : 400;
    return NextResponse.json(
      {
        formErrors: result.field ? [] : [result.message],
        fieldErrors: result.field ? { [result.field]: [result.message] } : {},
      },
      { status },
    );
  }

  return NextResponse.json(result);
});
