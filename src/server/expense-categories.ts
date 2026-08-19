import "server-only";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import type { CurrentUser } from "@/lib/auth/guard";

export const createCategorySchema = z.object({
  name: z.string().trim().min(1, "Category name is required"),
});

export type CreateCategoryResult =
  | { status: "ok"; categoryId: string }
  | { status: "error"; message: string };

/** RF-20: only the Administrator may add or deactivate a category. */
export async function createExpenseCategory(name: string): Promise<CreateCategoryResult> {
  const existing = await prisma.expenseCategory.findUnique({ where: { name } });
  if (existing) {
    if (existing.active) {
      return { status: "error", message: "A category with this name already exists" };
    }
    await prisma.expenseCategory.update({ where: { id: existing.id }, data: { active: true } });
    return { status: "ok", categoryId: existing.id };
  }

  const category = await prisma.expenseCategory.create({ data: { name } });
  return { status: "ok", categoryId: category.id };
}

export async function deactivateExpenseCategory(
  user: CurrentUser,
  categoryId: string,
): Promise<{ status: "ok" } | { status: "error"; message: string }> {
  const category = await prisma.expenseCategory.findUnique({ where: { id: categoryId } });
  if (!category) {
    return { status: "error", message: "Category not found" };
  }

  await prisma.$transaction(async (tx) => {
    await tx.expenseCategory.update({ where: { id: categoryId }, data: { active: false } });
    await writeAudit(tx, {
      userId: user.id,
      action: "EXPENSE_CATEGORY_MANAGEMENT",
      entityRef: `ExpenseCategory #${categoryId} (${category.name}) deactivated`,
    });
  });

  return { status: "ok" };
}

/** Requested extension beyond RF-20: the Administrator may reactivate a deactivated category. */
export async function activateExpenseCategory(
  user: CurrentUser,
  categoryId: string,
): Promise<{ status: "ok" } | { status: "error"; message: string }> {
  const category = await prisma.expenseCategory.findUnique({ where: { id: categoryId } });
  if (!category) {
    return { status: "error", message: "Category not found" };
  }

  await prisma.$transaction(async (tx) => {
    await tx.expenseCategory.update({ where: { id: categoryId }, data: { active: true } });
    await writeAudit(tx, {
      userId: user.id,
      action: "EXPENSE_CATEGORY_MANAGEMENT",
      entityRef: `ExpenseCategory #${categoryId} (${category.name}) reactivated`,
    });
  });

  return { status: "ok" };
}

export type DeleteExpenseCategoryResult = { status: "ok" } | { status: "error"; message: string };

/**
 * Requested extension beyond RF-20: the Administrator may permanently delete
 * a category, but only once no Expense references it — Expense.categoryId is
 * a Restrict FK by design, since a past expense's category must remain
 * resolvable forever, the same historicisation guarantee deleteCustomer()
 * and deleteProduct() give sales history. This function checks that up front
 * and returns a clear reason rather than letting the FK constraint surface
 * as a raw database error.
 */
export async function deleteExpenseCategory(
  user: CurrentUser,
  categoryId: string,
): Promise<DeleteExpenseCategoryResult> {
  const category = await prisma.expenseCategory.findUnique({ where: { id: categoryId } });
  if (!category) {
    return { status: "error", message: "Category not found" };
  }

  const expenseCount = await prisma.expense.count({ where: { categoryId } });
  if (expenseCount > 0) {
    return {
      status: "error",
      message: `Cannot delete — ${expenseCount} expense${expenseCount === 1 ? "" : "s"} reference this category.`,
    };
  }

  await prisma.$transaction(async (tx) => {
    await tx.expenseCategory.delete({ where: { id: categoryId } });
    await writeAudit(tx, {
      userId: user.id,
      action: "EXPENSE_CATEGORY_MANAGEMENT",
      entityRef: `ExpenseCategory #${categoryId} (${category.name}) deleted`,
    });
  });

  return { status: "ok" };
}
