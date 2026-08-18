import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth/guard";
import { ExpenseForm } from "./expense-form";

export default async function NewExpensePage() {
  await requirePermission("EXPENSES", "WRITE");

  const categories = await prisma.expenseCategory.findMany({
    where: { active: true },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-lg font-semibold">New Expense</h1>
      <ExpenseForm categories={categories} />
    </div>
  );
}
