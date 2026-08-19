/**
 * Server-side session and permission enforcement.
 *
 * This is the real security boundary. Middleware (src/middleware.ts) only
 * redirects unauthenticated *page* requests as a cheap early filter — it
 * cannot reach Prisma on the Edge runtime, and Next.js has had a documented
 * middleware-bypass CVE class, so it must never be treated as the sole
 * gate. Every server component, route handler and server action that reads
 * or writes protected data calls `requireSession()` or `requirePermission()`
 * directly, independent of whatever the page around it already checked.
 */

import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/session";
import { can, canLevel, type Action, type AccessLevel, type Resource } from "@/lib/auth/permissions";
import type { Role } from "@prisma/client";

export interface CurrentUser {
  id: string;
  username: string;
  role: Role;
}

/**
 * Resolves the current session, if any. Returns null for a missing token,
 * an invalid/expired signature, a user that no longer exists, a user whose
 * account has since been deactivated, or a user who has been soft-deleted —
 * all of these mean "not authenticated" from this point forward.
 */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const payload = await verifySessionToken(token);
  if (!payload) return null;

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: { id: true, username: true, role: true, active: true, deletedAt: true },
  });
  if (!user || !user.active || user.deletedAt) return null;

  return { id: user.id, username: user.username, role: user.role };
}

/** Redirects to /login if there is no valid, active session. */
export async function requireSession(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  return user;
}

/**
 * Redirects to /login if unauthenticated, or to /forbidden if the session is
 * valid but lacks the required access level on the given resource. This is
 * the call every protected page.tsx and every server action makes as its
 * first statement.
 *
 * Route handlers under src/app/api/** must NOT use this — a JSON API client
 * expects a 401/403 response body, not a 307 redirect to an HTML page. They
 * use requireApiPermission() below instead, via withApiAuth().
 */
export async function requirePermission(
  resource: Resource,
  level: AccessLevel,
): Promise<CurrentUser> {
  const user = await requireSession();
  if (!(await canLevel(user.role, resource, level))) {
    redirect("/forbidden");
  }
  return user;
}

/**
 * Like requirePermission(), but checks a specific CRUD action rather than
 * the READ/WRITE compatibility level. Prefer this in new code — the level-
 * based variant exists only so pre-existing call sites didn't all need
 * rewriting in the same change as the permission storage migration.
 */
export async function requireAction(resource: Resource, action: Action): Promise<CurrentUser> {
  const user = await requireSession();
  if (!(await can(user.role, resource, action))) {
    redirect("/forbidden");
  }
  return user;
}

/** Thrown by requireApiPermission(); caught and turned into a response by withApiAuth(). */
export class ApiAuthError extends Error {
  constructor(public readonly status: 401 | 403) {
    super(status === 401 ? "Authentication required" : "Permission denied");
  }
}

/** The API-route counterpart of requirePermission() — throws instead of redirecting. */
export async function requireApiPermission(
  resource: Resource,
  level: AccessLevel,
): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new ApiAuthError(401);
  }
  if (!(await canLevel(user.role, resource, level))) {
    throw new ApiAuthError(403);
  }
  return user;
}

/** requireApiPermission() with no resource/level check — session presence only. */
export async function requireApiSession(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new ApiAuthError(401);
  }
  return user;
}

/** The API-route counterpart of requireAction() — throws instead of redirecting. */
export async function requireApiAction(resource: Resource, action: Action): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new ApiAuthError(401);
  }
  if (!(await can(user.role, resource, action))) {
    throw new ApiAuthError(403);
  }
  return user;
}
