import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiPermission, requireApiAction } from "@/lib/auth/guard";
import { withApiAuth } from "@/lib/auth/with-api-auth";
import { expenseSchema } from "@/lib/validation/expense";
import { createExpense } from "@/server/expenses";
import { fieldErrorsFromZod } from "@/lib/errors";

export const GET = withApiAuth(async () => {
  await requireApiPermission("EXPENSES", "READ");

  const expenses = await prisma.expense.findMany({
    include: { category: true },
    orderBy: { date: "desc" },
  });

  return NextResponse.json({ expenses });
});

/** RF-19: only roles with canCreate on EXPENSES may register one (Financial Manager, and the Administrator superuser). */
export const POST = withApiAuth(async (request: Request) => {
  const user = await requireApiAction("EXPENSES", "CREATE");

  const body = await request.json().catch(() => null);
  const parsed = expenseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(fieldErrorsFromZod(parsed.error), { status: 400 });
  }

  const result = await createExpense(user, parsed.data);
  if (result.status === "error") {
    return NextResponse.json(
      {
        formErrors: result.field ? [] : [result.message],
        fieldErrors: result.field ? { [result.field]: [result.message] } : {},
      },
      { status: 400 },
    );
  }

  return NextResponse.json({ expenseId: result.expenseId }, { status: 201 });
});
