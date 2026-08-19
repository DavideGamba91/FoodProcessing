"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth/guard";
import { createUserSchema, createUser, updateUser, deleteUser } from "@/server/users";
import { fieldErrorsFromZod, type FieldErrors } from "@/lib/errors";

export type CreateUserState = { status: "idle" } | ({ status: "error" } & FieldErrors);

export async function createUserAction(
  _prev: CreateUserState,
  formData: FormData,
): Promise<CreateUserState> {
  const actor = await requirePermission("USERS", "WRITE");

  const parsed = createUserSchema.safeParse({
    username: formData.get("username"),
    password: formData.get("password"),
    role: formData.get("role"),
  });
  if (!parsed.success) {
    return { status: "error", ...fieldErrorsFromZod(parsed.error) };
  }

  const result = await createUser(actor, parsed.data);
  if (result.status === "error") {
    return {
      status: "error",
      formErrors: result.field ? [] : [result.message],
      fieldErrors: result.field ? { [result.field]: [result.message] } : {},
    };
  }

  revalidatePath("/users");
  redirect("/users");
}

export async function toggleUserActiveAction(userId: string, active: boolean): Promise<void> {
  const actor = await requirePermission("USERS", "WRITE");
  await updateUser(actor, userId, { active });
  revalidatePath("/users");
}

export type DeleteUserActionResult = { status: "ok" } | { status: "error"; message: string };

export async function deleteUserAction(userId: string): Promise<DeleteUserActionResult> {
  const actor = await requirePermission("USERS", "WRITE");

  const result = await deleteUser(actor, userId);
  if (result.status === "error") {
    return { status: "error", message: result.message };
  }

  revalidatePath("/users");
  return { status: "ok" };
}
