import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiPermission } from "@/lib/auth/guard";
import { withApiAuth } from "@/lib/auth/with-api-auth";
import { createUserSchema, createUser } from "@/server/users";
import { fieldErrorsFromZod } from "@/lib/errors";

/** RF-23: user management is Administrator-only, per the SDD's RBAC table. */
export const GET = withApiAuth(async () => {
  await requireApiPermission("USERS", "READ");

  const users = await prisma.user.findMany({
    select: { id: true, username: true, role: true, active: true, createdAt: true },
    orderBy: { username: "asc" },
  });

  return NextResponse.json({ users });
});

export const POST = withApiAuth(async (request: Request) => {
  const actor = await requireApiPermission("USERS", "WRITE");

  const body = await request.json().catch(() => null);
  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(fieldErrorsFromZod(parsed.error), { status: 400 });
  }

  const result = await createUser(actor, parsed.data);
  if (result.status === "error") {
    return NextResponse.json(
      {
        formErrors: result.field ? [] : [result.message],
        fieldErrors: result.field ? { [result.field]: [result.message] } : {},
      },
      { status: 400 },
    );
  }

  return NextResponse.json({ userId: result.userId }, { status: 201 });
});
