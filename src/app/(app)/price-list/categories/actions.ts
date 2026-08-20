"use server";

import { revalidatePath } from "next/cache";
import { requirePermission, requireAction } from "@/lib/auth/guard";
import {
  createProductCategorySchema,
  createProductCategory,
  deactivateProductCategory,
  activateProductCategory,
  deleteProductCategory,
} from "@/server/product-categories";
import { fieldErrorsFromZod, type FieldErrors } from "@/lib/errors";

export type CategoryFormState = { status: "idle" } | ({ status: "error" } & FieldErrors);

/** Only the Administrator (via PRICE_LIST write access) may add a category. */
export async function createCategoryAction(
  _prev: CategoryFormState,
  formData: FormData,
): Promise<CategoryFormState> {
  await requirePermission("PRICE_LIST", "WRITE");

  const parsed = createProductCategorySchema.safeParse({ name: formData.get("name") });
  if (!parsed.success) {
    return { status: "error", ...fieldErrorsFromZod(parsed.error) };
  }

  const result = await createProductCategory(parsed.data.name);
  if (result.status === "error") {
    return { status: "error", formErrors: [], fieldErrors: { name: [result.message] } };
  }

  revalidatePath("/price-list/categories");
  return { status: "idle" };
}

export async function deactivateCategoryAction(categoryId: string): Promise<void> {
  const user = await requirePermission("PRICE_LIST", "WRITE");
  await deactivateProductCategory(user, categoryId);
  revalidatePath("/price-list/categories");
}

export async function activateCategoryAction(categoryId: string): Promise<void> {
  const user = await requireAction("PRICE_LIST", "UPDATE");
  await activateProductCategory(user, categoryId);
  revalidatePath("/price-list/categories");
}

export type DeleteCategoryActionResult = { status: "ok" } | { status: "error"; message: string };

export async function deleteCategoryAction(categoryId: string): Promise<DeleteCategoryActionResult> {
  const user = await requireAction("PRICE_LIST", "DELETE");

  const result = await deleteProductCategory(user, categoryId);
  if (result.status === "error") {
    return { status: "error", message: result.message };
  }

  revalidatePath("/price-list/categories");
  return { status: "ok" };
}
