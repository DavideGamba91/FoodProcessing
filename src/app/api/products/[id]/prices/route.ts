import { NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/auth/guard";
import { withApiAuth } from "@/lib/auth/with-api-auth";
import { updatePriceSchema, updateProductPrice } from "@/server/products";
import { fieldErrorsFromZod } from "@/lib/errors";

/**
 * RF-01: takes exactly one (customerType, price) pair, matching the SDD's
 * endpoint contract verbatim. Editing both of a product's prices is two
 * separate calls from the UI (each with its own save button), which keeps
 * every operation a single round trip rather than inventing a batch shape
 * the SDD does not define.
 */
export const PUT = withApiAuth(async (
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) => {
  const user = await requireApiPermission("PRICE_LIST", "WRITE");
  const { id: productId } = await params;

  const body = await request.json().catch(() => null);
  const parsed = updatePriceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(fieldErrorsFromZod(parsed.error), { status: 400 });
  }

  const result = await updateProductPrice(user, productId, parsed.data.customerType, parsed.data.price);
  if (result.status === "error") {
    const status = result.message === "Product not found" ? 404 : 400;
    return NextResponse.json({ formErrors: [result.message], fieldErrors: {} }, { status });
  }

  return NextResponse.json({ priceMinor: result.priceMinor });
});
