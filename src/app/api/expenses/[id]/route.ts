import { NextResponse } from "next/server";
import { requireApiAction } from "@/lib/auth/guard";
import { withApiAuth } from "@/lib/auth/with-api-auth";
import { deleteExpense } from "@/server/expenses";

/**
 * Documented extension beyond the SDD, requested directly: Administrator
 * and Financial Manager (both have canDelete on EXPENSES by default) may
 * delete an expense outright.
 */
export const DELETE = withApiAuth(async (
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) => {
  const user = await requireApiAction("EXPENSES", "DELETE");
  const { id } = await params;

  const result = await deleteExpense(user, id);
  if (result.status === "error") {
    return NextResponse.json({ formErrors: [result.message], fieldErrors: {} }, { status: 404 });
  }

  return NextResponse.json({ status: "ok" });
});
