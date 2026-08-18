import { NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/auth/guard";
import { withApiAuth } from "@/lib/auth/with-api-auth";
import { stockLoadSchema, createStockLoad } from "@/server/stock";
import { fieldErrorsFromZod } from "@/lib/errors";

/** POST /api/stock/loads — RF-16/RF-17/RF-18. */
export const POST = withApiAuth(async (request: Request) => {
  const user = await requireApiPermission("SALES_STOCK", "WRITE");

  const body = await request.json().catch(() => null);
  const parsed = stockLoadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(fieldErrorsFromZod(parsed.error), { status: 400 });
  }

  const result = await createStockLoad(user, parsed.data);
  if (result.status === "error") {
    return NextResponse.json(
      {
        formErrors: result.field ? [] : [result.message],
        fieldErrors: result.field ? { [result.field]: [result.message] } : {},
      },
      { status: 400 },
    );
  }

  return NextResponse.json({ status: "ok" }, { status: 201 });
});
