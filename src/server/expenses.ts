import "server-only";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { parseMoneyInput } from "@/lib/format/money";
import { parseIsoDateStrict } from "@/lib/format/date";
import type { ExpenseInput } from "@/lib/validation/expense";
import type { CurrentUser } from "@/lib/auth/guard";

/** The seed's fixed name for the category a salary defaults to when none is picked explicitly. */
export const SALARY_DEFAULT_CATEGORY_NAME = "Salaries";

export type CreateExpenseResult =
  | { status: "ok"; expenseId: string }
  | { status: "error"; message: string; field?: string };

/**
 * RF-19/RF-20: registers either a general expense or a salary. `date` and
 * `categoryId` are mandatory for both (see the resolution note in
 * lib/validation/expense.ts) — for a salary the caller may omit
 * `categoryId` from the form and this function resolves it to the
 * "Salaries" category automatically, so the UI never needs to ask a
 * Financial Manager to pick a category for a salary line.
 */
export async function createExpense(
  user: CurrentUser,
  input: ExpenseInput,
): Promise<CreateExpenseResult> {
  const date = parseIsoDateStrict(input.date);
  if (!date) {
    return { status: "error", message: "Enter a valid calendar date", field: "date" };
  }

  const amountMinor = parseMoneyInput(input.amount);
  if (amountMinor === null || amountMinor <= 0) {
    return { status: "error", message: "Amount must be a positive number", field: "amount" };
  }

  // A GENERAL expense's categoryId is always present here (the schema
  // requires min(1)). A SALARY expense's categoryId is optional in the
  // schema and resolved to the "Salaries" category below when omitted —
  // by the time this function reaches the category lookup, one of the two
  // paths has always produced a defined value.
  let categoryId: string;
  if (input.type === "SALARY" && !input.categoryId) {
    const salaryCategory = await prisma.expenseCategory.findUnique({
      where: { name: SALARY_DEFAULT_CATEGORY_NAME },
    });
    if (!salaryCategory) {
      return { status: "error", message: "The Salaries category is missing — contact an Administrator" };
    }
    categoryId = salaryCategory.id;
  } else {
    categoryId = input.categoryId!;
  }

  const category = await prisma.expenseCategory.findUnique({ where: { id: categoryId } });
  if (!category || !category.active) {
    return { status: "error", message: "Selected category is not available", field: "categoryId" };
  }

  const expense = await prisma.$transaction(async (tx) => {
    const created = await tx.expense.create({
      data: {
        type: input.type,
        description: input.type === "GENERAL" ? input.description : null,
        employeeName: input.type === "SALARY" ? input.employeeName : null,
        periodRef: input.type === "SALARY" ? input.periodRef : null,
        amount: (amountMinor / 100).toFixed(2),
        date,
        categoryId,
        userId: user.id,
      },
    });
    await writeAudit(tx, {
      userId: user.id,
      action: "EXPENSE_REGISTER",
      entityRef: `Expense #${created.id}`,
    });
    return created;
  });

  return { status: "ok", expenseId: expense.id };
}

export type DeleteExpenseResult = { status: "ok" } | { status: "error"; message: string };

/**
 * Documented extension beyond the SDD, requested directly: Administrator
 * and Financial Manager may delete an expense. Hard delete — an expense
 * has no downstream references (unlike a Sale, nothing else in the schema
 * points at it), so there is no cascade or restrict-FK risk in removing the
 * row outright, and one audit entry records the deletion the same way every
 * other write is tracked.
 */
export async function deleteExpense(user: CurrentUser, expenseId: string): Promise<DeleteExpenseResult> {
  const existing = await prisma.expense.findUnique({ where: { id: expenseId } });
  if (!existing) {
    return { status: "error", message: "Expense not found" };
  }

  await prisma.$transaction(async (tx) => {
    await tx.expense.delete({ where: { id: expenseId } });
    await writeAudit(tx, {
      userId: user.id,
      action: "EXPENSE_DELETE",
      entityRef: `Expense #${expenseId}`,
    });
  });

  return { status: "ok" };
}
