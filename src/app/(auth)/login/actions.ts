"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { verifyPassword } from "@/lib/auth/password";
import { issueSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth/session";
import { env } from "@/lib/env";

export type LoginState =
  | { status: "idle" }
  | { status: "error"; message: string };

/**
 * RF-22: empty fields or incorrect credentials are refused in 100% of
 * attempts, with no distinction between "unknown username" and "wrong
 * password" — that distinction would leak which usernames exist.
 */
export async function loginAction(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const username = String(formData.get("username") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (username === "" || password === "") {
    return { status: "error", message: "Username and password are required." };
  }

  const user = await prisma.user.findUnique({ where: { username } });

  const genericFailure: LoginState = {
    status: "error",
    message: "Incorrect username or password.",
  };

  if (!user || !user.active || user.deletedAt) {
    return genericFailure;
  }

  const passwordOk = await verifyPassword(password, user.passwordHash);
  if (!passwordOk) {
    return genericFailure;
  }

  const token = await issueSessionToken({ sub: user.id, role: user.role });
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.NODE_ENV === "production",
    path: "/",
    maxAge: env.SESSION_TTL_HOURS * 60 * 60,
  });

  redirect("/");
}

export async function logoutAction(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
  redirect("/login");
}
