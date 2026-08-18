"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAction } from "@/lib/auth/guard";
import { expenseSchema } from "@/lib/validation/expense";
import { createExpense } from "@/server/expenses";
import { fieldErrorsFromZod, type FieldErrors } from "@/lib/errors";

export type ExpenseFormState = { status: "idle" } | ({ status: "error" } & FieldErrors);

export async function createExpenseAction(
  _prev: ExpenseFormState,
  formData: FormData,
): Promise<ExpenseFormState> {
  const user = await requireAction("EXPENSES", "CREATE");

  const type = formData.get("type");
  const shared = {
    date: formData.get("date"),
    categoryId: formData.get("categoryId") || "",
    amount: formData.get("amount"),
  };

  const parsed = expenseSchema.safeParse(
    type === "SALARY"
      ? {
          ...shared,
          type: "SALARY",
          employeeName: formData.get("employeeName"),
          periodRef: formData.get("periodRef"),
        }
      : {
          ...shared,
          type: "GENERAL",
          description: formData.get("description"),
        },
  );

  if (!parsed.success) {
    return { status: "error", ...fieldErrorsFromZod(parsed.error) };
  }

  const result = await createExpense(user, parsed.data);
  if (result.status === "error") {
    return {
      status: "error",
      formErrors: result.field ? [] : [result.message],
      fieldErrors: result.field ? { [result.field]: [result.message] } : {},
    };
  }

  revalidatePath("/expenses");
  redirect("/expenses");
}
