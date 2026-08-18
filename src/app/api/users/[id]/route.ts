import { NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/auth/guard";
import { withApiAuth } from "@/lib/auth/with-api-auth";
import { updateUserSchema, updateUser } from "@/server/users";
import { fieldErrorsFromZod } from "@/lib/errors";

/**
 * Documented extension beyond the SDD's literal endpoint list — see the
 * comment on updateUser() in src/server/users.ts for why this exists.
 */
export const PUT = withApiAuth(async (
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) => {
  const actor = await requireApiPermission("USERS", "WRITE");
  const { id } = await params;

  const body = await request.json().catch(() => null);
  const parsed = updateUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(fieldErrorsFromZod(parsed.error), { status: 400 });
  }

  const result = await updateUser(actor, id, parsed.data);
  if (result.status === "error") {
    return NextResponse.json({ formErrors: [result.message], fieldErrors: {} }, { status: 404 });
  }

  return NextResponse.json(result);
});
