import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission, getCurrentUser } from "@/lib/auth/guard";
import { can } from "@/lib/auth/permissions";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { Money } from "@/components/ui/money";
import { DateText } from "@/components/ui/date-text";
import { Pagination } from "@/components/ui/pagination";
import { TableFilters, type FilterField } from "@/components/ui/table-filters";
import { parseSort, parseDateParam } from "@/lib/table-params";
import { formatPeriodRef } from "@/lib/validation/expense";
import { DeleteExpenseButton } from "./delete-expense-button";
import type { Expense, ExpenseCategory, Prisma } from "@prisma/client";

const PAGE_SIZE = 25;

type ExpenseRow = Expense & { category: ExpenseCategory };

/**
 * No "detail" key: that column renders `description` for general expenses and
 * `employeeName (period)` for salaries — three nullable fields with no single
 * backing column, so there is nothing coherent to order by.
 */
const SORTABLE = ["date", "amount", "type", "category"] as const;

function expenseLabel(e: Expense): string {
  return e.type === "GENERAL" ? (e.description ?? "") : `${e.employeeName} salary`;
}

export default async function ExpensesPage({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string;
    sort?: string;
    dir?: string;
    from?: string;
    to?: string;
    type?: string;
    category?: string;
  }>;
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

  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const sort = parseSort(sp, SORTABLE, { key: "date", dir: "desc" });

  const from = parseDateParam(sp.from);
  const to = parseDateParam(sp.to);
  const typeFilter = sp.type === "GENERAL" || sp.type === "SALARY" ? sp.type : undefined;
  const categoryId = sp.category?.trim() || undefined;
  const isFiltered =
    from !== undefined || to !== undefined || typeFilter !== undefined || categoryId !== undefined;

  // gte/lte are inclusive, so a month's first and last day are both included.
  const where: Prisma.ExpenseWhereInput = {
    ...(from || to ? { date: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}),
    ...(typeFilter ? { type: typeFilter } : {}),
    ...(categoryId ? { categoryId } : {}),
  };

  // "category" is a relation; the rest are Expense's own columns.
  const orderBy: Prisma.ExpenseOrderByWithRelationInput =
    sort.key === "category" ? { category: { name: sort.dir } } : { [sort.key]: sort.dir };

  const [expenses, total, categories] = await Promise.all([
    prisma.expense.findMany({
      where,
      include: { category: true },
      orderBy,
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    // Same where as findMany: an unfiltered count would page into nothing.
    prisma.expense.count({ where }),
    prisma.expenseCategory.findMany({
      where: { active: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const filters: FilterField[] = [
    { kind: "date", name: "from", label: "From" },
    { kind: "date", name: "to", label: "To" },
    {
      kind: "select",
      name: "type",
      label: "Type",
      options: [
        { value: "", label: "All" },
        { value: "GENERAL", label: "General" },
        { value: "SALARY", label: "Salary" },
      ],
    },
    {
      kind: "select",
      name: "category",
      label: "Category",
      options: [
        { value: "", label: "All categories" },
        ...categories.map((c) => ({ value: c.id, label: c.name })),
      ],
    },
  ];

  const activeParams = {
    from: sp.from,
    to: sp.to,
    type: sp.type,
    category: sp.category,
  };

  const columns: DataTableColumn<ExpenseRow>[] = [
    { key: "date", header: "Date", sortKey: "date", render: (e) => <DateText value={e.date} /> },
    {
      key: "type",
      header: "Type",
      sortKey: "type",
      render: (e) => (e.type === "GENERAL" ? "General" : "Salary"),
    },
    {
      // No sortKey: this composes description OR employeeName + period across
      // three nullable fields, so there is no single column to order by.
      key: "detail",
      header: "Detail",
      render: (e) =>
        e.type === "GENERAL"
          ? e.description
          : `${e.employeeName} (${formatPeriodRef(e.periodRef!)})`,
    },
    { key: "category", header: "Category", sortKey: "category", render: (e) => e.category.name },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      sortKey: "amount",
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-semibold">Expenses</h1>
        <div className="flex flex-wrap gap-3 text-sm">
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

      <TableFilters
        action="/expenses"
        fields={filters}
        values={activeParams}
        hidden={{ sort: sp.sort, dir: sp.dir }}
      />

      {expenses.length === 0 && !isFiltered ? (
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
            emptyMessage="No expenses match these filters."
            caption="Expenses"
            sort={sort}
            basePath="/expenses"
            params={activeParams}
          />
          <Pagination
            page={page}
            pageCount={Math.ceil(total / PAGE_SIZE)}
            baseHref="/expenses"
            params={{ ...activeParams, sort: sp.sort, dir: sp.dir }}
          />
        </>
      )}
    </div>
  );
}
