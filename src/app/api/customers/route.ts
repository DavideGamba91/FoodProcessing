import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiPermission } from "@/lib/auth/guard";
import { withApiAuth } from "@/lib/auth/with-api-auth";
import { customerSchema, createCustomer } from "@/server/customers";
import { fieldErrorsFromZod } from "@/lib/errors";

/**
 * B2B customers exist to serve sales, so both read and write are gated on
 * SALES_STOCK — the SDD's RBAC table has no separate "customers" column
 * (see permissions.ts). Read is available to every role that can read
 * sales; write follows the same roles that may register a sale.
 */
export const GET = withApiAuth(async () => {
  await requireApiPermission("SALES_STOCK", "READ");

  const customers = await prisma.customer.findMany({ orderBy: { name: "asc" } });
  return NextResponse.json({ customers });
});

export const POST = withApiAuth(async (request: Request) => {
  await requireApiPermission("SALES_STOCK", "WRITE");

  const body = await request.json().catch(() => null);
  const parsed = customerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(fieldErrorsFromZod(parsed.error), { status: 400 });
  }

  const result = await createCustomer(parsed.data);
  return NextResponse.json(result, { status: 201 });
});
