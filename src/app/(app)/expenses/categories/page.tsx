import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth/guard";
import { CategoryList } from "./category-list";
import { NewCategoryForm } from "./new-category-form";

/** RF-20: only the Administrator may add or deactivate a category. */
export default async function ExpenseCategoriesPage() {
  await requirePermission("EXPENSE_CATEGORIES", "WRITE");

  const categories = await prisma.expenseCategory.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { expenses: true } } },
  });

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-lg font-semibold">Expense Categories</h1>
      <NewCategoryForm />
      <CategoryList categories={categories} />
    </div>
  );
}
