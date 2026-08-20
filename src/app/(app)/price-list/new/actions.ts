"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth/guard";
import { createProductSchema, createProduct } from "@/server/products";
import { fieldErrorsFromZod, type FieldErrors } from "@/lib/errors";

export type CreateProductState = { status: "idle" } | ({ status: "error" } & FieldErrors);

export async function createProductAction(
  _prev: CreateProductState,
  formData: FormData,
): Promise<CreateProductState> {
  const user = await requirePermission("PRICE_LIST", "WRITE");

  const parsed = createProductSchema.safeParse({
    name: formData.get("name"),
    unit: formData.get("unit"),
    categoryId: formData.get("categoryId"),
  });
  if (!parsed.success) {
    return { status: "error", ...fieldErrorsFromZod(parsed.error) };
  }

  const result = await createProduct(user, parsed.data);
  if (result.status === "error") {
    return {
      status: "error",
      formErrors: result.field ? [] : [result.message],
      fieldErrors: result.field ? { [result.field]: [result.message] } : {},
    };
  }

  revalidatePath("/price-list");
  redirect("/price-list");
}
