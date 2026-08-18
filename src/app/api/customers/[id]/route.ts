import { NextResponse } from "next/server";
import { requireApiAction } from "@/lib/auth/guard";
import { withApiAuth } from "@/lib/auth/with-api-auth";
import { customerSchema, updateCustomer, deleteCustomer } from "@/server/customers";
import { fieldErrorsFromZod } from "@/lib/errors";

export const PUT = withApiAuth(async (
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) => {
  await requireApiAction("SALES_STOCK", "UPDATE");
  const { id } = await params;

  const body = await request.json().catch(() => null);
  const parsed = customerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(fieldErrorsFromZod(parsed.error), { status: 400 });
  }

  const result = await updateCustomer(id, parsed.data);
  if (result.status === "error") {
    return NextResponse.json({ formErrors: [result.message], fieldErrors: {} }, { status: 404 });
  }

  return NextResponse.json(result);
});

/** Requested extension beyond the SDD: a customer with no sales history may be deleted. */
export const DELETE = withApiAuth(async (
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) => {
  const user = await requireApiAction("SALES_STOCK", "DELETE");
  const { id } = await params;

  const result = await deleteCustomer(user, id);
  if (result.status === "error") {
    const status = result.message === "Customer not found" ? 404 : 409;
    return NextResponse.json({ formErrors: [result.message], fieldErrors: {} }, { status });
  }

  return NextResponse.json(result);
});
