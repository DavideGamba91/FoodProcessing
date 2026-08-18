"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/guard";
import { createCategorySchema, createExpenseCategory, deactivateExpenseCategory } from "@/server/expense-categories";
import { fieldErrorsFromZod, type FieldErrors } from "@/lib/errors";

export type CategoryFormState = { status: "idle" } | ({ status: "error" } & FieldErrors);

/** RF-20: only the Administrator may add a category. */
export async function createCategoryAction(
  _prev: CategoryFormState,
  formData: FormData,
): Promise<CategoryFormState> {
  await requirePermission("EXPENSE_CATEGORIES", "WRITE");

  const parsed = createCategorySchema.safeParse({ name: formData.get("name") });
  if (!parsed.success) {
    return { status: "error", ...fieldErrorsFromZod(parsed.error) };
  }

  const result = await createExpenseCategory(parsed.data.name);
  if (result.status === "error") {
    return { status: "error", formErrors: [], fieldErrors: { name: [result.message] } };
  }

  revalidatePath("/expenses/categories");
  return { status: "idle" };
}

export async function deactivateCategoryAction(categoryId: string): Promise<void> {
  await requirePermission("EXPENSE_CATEGORIES", "WRITE");
  await deactivateExpenseCategory(categoryId);
  revalidatePath("/expenses/categories");
}
