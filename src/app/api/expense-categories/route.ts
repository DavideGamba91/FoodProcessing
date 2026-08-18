import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiPermission } from "@/lib/auth/guard";
import { withApiAuth } from "@/lib/auth/with-api-auth";
import { createCategorySchema, createExpenseCategory } from "@/server/expense-categories";
import { fieldErrorsFromZod } from "@/lib/errors";

export const GET = withApiAuth(async () => {
  await requireApiPermission("EXPENSE_CATEGORIES", "READ");

  const categories = await prisma.expenseCategory.findMany({
    where: { active: true },
    orderBy: { name: "asc" },
  });

  return NextResponse.json({ categories });
});

/** RF-20: only the Administrator may add a category. */
export const POST = withApiAuth(async (request: Request) => {
  await requireApiPermission("EXPENSE_CATEGORIES", "WRITE");

  const body = await request.json().catch(() => null);
  const parsed = createCategorySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(fieldErrorsFromZod(parsed.error), { status: 400 });
  }

  const result = await createExpenseCategory(parsed.data.name);
  if (result.status === "error") {
    return NextResponse.json(
      { formErrors: [], fieldErrors: { name: [result.message] } },
      { status: 400 },
    );
  }

  return NextResponse.json({ categoryId: result.categoryId }, { status: 201 });
});
