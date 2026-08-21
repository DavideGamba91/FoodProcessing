import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/session";

/**
 * Edge-runtime pre-filter only: verifies the session cookie's signature and
 * redirects unauthenticated page requests to /login before they render.
 *
 * This is NOT the security boundary. It cannot reach Prisma (Edge runtime),
 * so it cannot check per-resource permissions or whether the user is still
 * active, and Next.js has had a documented middleware-bypass CVE class.
 * requirePermission() in src/lib/auth/guard.ts, called from every page and
 * every mutating route handler, is what actually enforces access.
 */
export async function proxy(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = token ? await verifySessionToken(token) : null;

  if (!session) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    // balaka-best-seal.png (public/): the login page's own brand mark must
    // load for the exact unauthenticated visitor this proxy would otherwise
    // redirect to /login — excluding it here is what makes that possible.
    "/((?!login|forbidden|api|_next/static|_next/image|icon.svg|balaka-best-seal.png).*)",
  ],
};
