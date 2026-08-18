import "server-only";
import { z } from "zod";
import { prisma } from "@/lib/db";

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
  categoryId: string,
): Promise<{ status: "ok" } | { status: "error"; message: string }> {
  const category = await prisma.expenseCategory.findUnique({ where: { id: categoryId } });
  if (!category) {
    return { status: "error", message: "Category not found" };
  }
  await prisma.expenseCategory.update({ where: { id: categoryId }, data: { active: false } });
  return { status: "ok" };
}
