import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAction } from "@/lib/auth/guard";
import { withApiAuth } from "@/lib/auth/with-api-auth";
import { updateProductName, deleteProduct } from "@/server/products";
import { fieldErrorsFromZod } from "@/lib/errors";

const updateNameSchema = z.object({ name: z.string().trim().min(1, "Product name is required") });

/** Requested extension beyond the SDD: a product's name may be edited after creation. */
export const PATCH = withApiAuth(async (
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) => {
  const user = await requireApiAction("PRICE_LIST", "UPDATE");
  const { id } = await params;

  const body = await request.json().catch(() => null);
  const parsed = updateNameSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(fieldErrorsFromZod(parsed.error), { status: 400 });
  }

  const result = await updateProductName(user, id, parsed.data.name);
  if (result.status === "error") {
    return NextResponse.json(
      {
        formErrors: result.field ? [] : [result.message],
        fieldErrors: result.field ? { [result.field]: [result.message] } : {},
      },
      { status: result.message === "Product not found" ? 404 : 400 },
    );
  }

  return NextResponse.json(result);
});

/** Requested extension beyond the SDD: a product never referenced by any sale line may be deleted. */
export const DELETE = withApiAuth(async (
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) => {
  const user = await requireApiAction("PRICE_LIST", "DELETE");
  const { id } = await params;

  const result = await deleteProduct(user, id);
  if (result.status === "error") {
    const status = result.message === "Product not found" ? 404 : 409;
    return NextResponse.json({ formErrors: [result.message], fieldErrors: {} }, { status });
  }

  return NextResponse.json(result);
});
