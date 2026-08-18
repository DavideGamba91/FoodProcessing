import "server-only";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { writeAudit } from "@/lib/audit";
import type { CurrentUser } from "@/lib/auth/guard";
import { Role } from "@prisma/client";

export const createUserSchema = z.object({
  username: z.string().trim().min(1, "Username is required"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  role: z.nativeEnum(Role),
});

export type CreateUserResult =
  | { status: "ok"; userId: string }
  | { status: "error"; message: string; field?: "username" };

/** RF-22/RF-23: only the Administrator manages users (SDD section 3, "Gestisce"). */
export async function createUser(
  actor: CurrentUser,
  input: z.infer<typeof createUserSchema>,
): Promise<CreateUserResult> {
  const existing = await prisma.user.findUnique({ where: { username: input.username } });
  if (existing) {
    return { status: "error", message: "A user with this username already exists", field: "username" };
  }

  const passwordHash = await hashPassword(input.password);

  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: { username: input.username, passwordHash, role: input.role },
    });
    await writeAudit(tx, {
      userId: actor.id,
      action: "USER_MANAGEMENT",
      entityRef: `User #${created.id} (${created.username})`,
    });
    return created;
  });

  return { status: "ok", userId: user.id };
}

export const updateUserSchema = z.object({
  role: z.nativeEnum(Role).optional(),
  active: z.boolean().optional(),
});

export type UpdateUserResult =
  | { status: "ok" }
  | { status: "error"; message: string };

/**
 * Documented extension beyond the SDD's literal GET/POST /api/users: the
 * SDD's own data model gives every user an `attivo` flag and describes
 * deactivation ("disattivazione anziche' cancellazione fisica") as the way
 * accounts are retired, but defines no endpoint to set it. This is that
 * endpoint. A deactivated user's still-valid session token stops working
 * immediately — see getCurrentUser() in lib/auth/guard.ts, which re-checks
 * `active` on every request rather than trusting the token alone.
 */
export async function updateUser(
  actor: CurrentUser,
  userId: string,
  input: z.infer<typeof updateUserSchema>,
): Promise<UpdateUserResult> {
  const existing = await prisma.user.findUnique({ where: { id: userId } });
  if (!existing) {
    return { status: "error", message: "User not found" };
  }

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: { ...(input.role !== undefined ? { role: input.role } : {}), ...(input.active !== undefined ? { active: input.active } : {}) },
    });
    await writeAudit(tx, {
      userId: actor.id,
      action: "USER_MANAGEMENT",
      entityRef: `User #${userId} (${existing.username})`,
    });
  });

  return { status: "ok" };
}
