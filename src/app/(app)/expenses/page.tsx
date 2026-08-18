import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission, getCurrentUser } from "@/lib/auth/guard";
import { can } from "@/lib/auth/permissions";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { Money } from "@/components/ui/money";
import { DateText } from "@/components/ui/date-text";
import { Pagination } from "@/components/ui/pagination";
import { formatPeriodRef } from "@/lib/validation/expense";
import { DeleteExpenseButton } from "./delete-expense-button";
import type { Expense, ExpenseCategory } from "@prisma/client";

const PAGE_SIZE = 25;

type ExpenseRow = Expense & { category: ExpenseCategory };

function expenseLabel(e: Expense): string {
  return e.type === "GENERAL" ? (e.description ?? "") : `${e.employeeName} salary`;
}

export default async function ExpensesPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  await requirePermission("EXPENSES", "READ");
  const user = await getCurrentUser();
  const [canCreate, canDelete, canManageCategories] = user
    ? await Promise.all([
        can(user.role, "EXPENSES", "CREATE"),
        can(user.role, "EXPENSES", "DELETE"),
        can(user.role, "EXPENSE_CATEGORIES", "UPDATE"),
      ])
    : [false, false, false];

  const { page: pageParam } = await searchParams;
  const page = Math.max(1, Number(pageParam) || 1);

  const [expenses, total] = await Promise.all([
    prisma.expense.findMany({
      include: { category: true },
      orderBy: { date: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.expense.count(),
  ]);

  const columns: DataTableColumn<ExpenseRow>[] = [
    { key: "date", header: "Date", render: (e) => <DateText value={e.date} /> },
    { key: "type", header: "Type", render: (e) => (e.type === "GENERAL" ? "General" : "Salary") },
    {
      key: "detail",
      header: "Detail",
      render: (e) =>
        e.type === "GENERAL"
          ? e.description
          : `${e.employeeName} (${formatPeriodRef(e.periodRef!)})`,
    },
    { key: "category", header: "Category", render: (e) => e.category.name },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      render: (e) => <Money valueMinor={Math.round(Number(e.amount) * 100)} />,
    },
    ...(canDelete
      ? [
          {
            key: "delete",
            header: "",
            render: (e: Expense) => <DeleteExpenseButton expenseId={e.id} label={expenseLabel(e)} />,
          } satisfies DataTableColumn<ExpenseRow>,
        ]
      : []),
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">Expenses</h1>
        <div className="flex gap-3 text-sm">
          {canManageCategories && (
            <Link href="/expenses/categories" className="text-accent underline">
              Manage categories
            </Link>
          )}
          {canCreate && (
            <Link href="/expenses/new" className="text-accent underline">
              New expense
            </Link>
          )}
        </div>
      </div>

      {expenses.length === 0 ? (
        <EmptyState
          message="No expenses recorded yet."
          actionHref={canCreate ? "/expenses/new" : undefined}
          actionLabel={canCreate ? "Record the first expense" : undefined}
        />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={expenses}
            getRowKey={(e) => e.id}
            emptyMessage="No expenses recorded yet."
            caption="Expenses"
          />
          <Pagination page={page} pageCount={Math.ceil(total / PAGE_SIZE)} baseHref="/expenses" />
        </>
      )}
    </div>
  );
}
