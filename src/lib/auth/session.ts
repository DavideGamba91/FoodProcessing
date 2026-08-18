/**
 * Session issuance and verification (RF-22).
 *
 * A signed JWT (HS256, via `jose`) is stored in an httpOnly cookie. `jose`
 * runs on both the Node and Edge runtimes, so the same verification code
 * works in middleware (Edge) and in server components/route handlers (Node).
 *
 * The JWT proves *who claims to be logged in*; it does not by itself prove
 * the user is still active. Every real access check goes through
 * `getCurrentUser()` / `requireSession()` below, which re-reads the user row
 * and checks `active`, so a deactivated account's still-valid token stops
 * working immediately (SDD: "disattivazione anziche' cancellazione fisica").
 */

import { SignJWT, jwtVerify } from "jose";
import type { Role } from "@prisma/client";
import { env } from "@/lib/env";

export const SESSION_COOKIE_NAME = "fp_session";

export interface SessionPayload {
  sub: string; // user id
  role: Role;
}

function getSigningKey(): Uint8Array {
  return new TextEncoder().encode(env.AUTH_SECRET);
}

/** Issues a signed JWT for the given user, expiring after SESSION_TTL_HOURS. */
export async function issueSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({ role: payload.role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(`${env.SESSION_TTL_HOURS}h`)
    .sign(getSigningKey());
}

/**
 * Verifies a session token's signature and expiry only. This does NOT check
 * whether the user still exists or is still active — callers that need that
 * guarantee must use `getCurrentUser()` instead. Safe to call from
 * middleware (Edge runtime), which is why it is kept separate and minimal.
 */
export async function verifySessionToken(
  token: string,
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSigningKey());
    if (typeof payload.sub !== "string" || typeof payload.role !== "string") {
      return null;
    }
    return { sub: payload.sub, role: payload.role as Role };
  } catch {
    return null;
  }
}
