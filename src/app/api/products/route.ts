import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiPermission } from "@/lib/auth/guard";
import { withApiAuth } from "@/lib/auth/with-api-auth";
import { createProductSchema, createProduct } from "@/server/products";
import { fieldErrorsFromZod } from "@/lib/errors";

/** GET /api/products — every role may read the price list (SDD section 3). */
export const GET = withApiAuth(async () => {
  await requireApiPermission("PRICE_LIST", "READ");

  const products = await prisma.product.findMany({
    where: { active: true },
    include: { prices: true, stock: true, category: true },
    orderBy: { name: "asc" },
  });

  return NextResponse.json({ products });
});

/** POST /api/products — RF-01: only CEO or Administrator may add a product. */
export const POST = withApiAuth(async (request: Request) => {
  const user = await requireApiPermission("PRICE_LIST", "WRITE");

  const body = await request.json().catch(() => null);
  const parsed = createProductSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(fieldErrorsFromZod(parsed.error), { status: 400 });
  }

  const result = await createProduct(user, parsed.data);
  if (result.status === "error") {
    return NextResponse.json(
      { formErrors: result.field ? [] : [result.message], fieldErrors: result.field ? { [result.field]: [result.message] } : {} },
      { status: 400 },
    );
  }

  return NextResponse.json({ productId: result.productId }, { status: 201 });
});
