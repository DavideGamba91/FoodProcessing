"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth/guard";
import { stockLoadSchema, createStockLoad } from "@/server/stock";
import { fieldErrorsFromZod, type FieldErrors } from "@/lib/errors";

export type StockLoadState = { status: "idle" } | ({ status: "error" } & FieldErrors);

export async function createStockLoadAction(
  _prev: StockLoadState,
  formData: FormData,
): Promise<StockLoadState> {
  const user = await requirePermission("SALES_STOCK", "WRITE");

  const parsed = stockLoadSchema.safeParse({
    productId: formData.get("productId"),
    quantity: formData.get("quantity"),
    unit: formData.get("unit"),
  });
  if (!parsed.success) {
    return { status: "error", ...fieldErrorsFromZod(parsed.error) };
  }

  const result = await createStockLoad(user, parsed.data);
  if (result.status === "error") {
    return {
      status: "error",
      formErrors: result.field ? [] : [result.message],
      fieldErrors: result.field ? { [result.field]: [result.message] } : {},
    };
  }

  revalidatePath("/stock");
  redirect("/stock");
}
