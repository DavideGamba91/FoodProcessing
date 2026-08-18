"use server";

import { revalidatePath } from "next/cache";
import { requireAction } from "@/lib/auth/guard";
import { deleteExpense } from "@/server/expenses";

export type DeleteExpenseState = { status: "idle" } | { status: "error"; message: string };

/**
 * Documented extension beyond the SDD, requested directly: Administrator
 * and Financial Manager may delete an expense. Both have canDelete on
 * EXPENSES by default (Financial Manager: full CRUD on the expenses they
 * own the workflow for; Administrator: superuser).
 */
export async function deleteExpenseAction(expenseId: string): Promise<DeleteExpenseState> {
  const user = await requireAction("EXPENSES", "DELETE");

  const result = await deleteExpense(user, expenseId);
  if (result.status === "error") {
    return { status: "error", message: result.message };
  }

  revalidatePath("/expenses");
  return { status: "idle" };
}
