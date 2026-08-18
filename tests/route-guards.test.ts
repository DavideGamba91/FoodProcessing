import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

/**
 * Hiding a nav link is UX, not security (see permissions.ts / guard.ts). The
 * actual boundary is every page.tsx and route.ts calling one of the guard
 * functions as its own check, independent of what the layout or caller
 * already verified. Pages and server actions use requireSession()/
 * requirePermission()/requireAction() (which redirect); route.ts files
 * under app/api/** use requireApiSession()/requireApiPermission()/
 * requireApiAction() (which throw, so withApiAuth() can turn a denial into
 * a real 401/403 JSON response instead of a redirect an API client would
 * have to follow). The Action-suffixed variants check a specific CRUD verb
 * (CREATE/READ/UPDATE/DELETE) rather than the READ/WRITE compatibility
 * level. This test walks the App Router tree and fails any file that skips
 * its guard, so a forgotten check is caught here rather than discovered in
 * production.
 *
 * Pages under the (auth) route group are exempt by design: /login must be
 * reachable without a session (it calls getCurrentUser() to redirect *away*
 * if already authenticated, which is deliberately not requireSession()).
 * /forbidden is exempt for the same reason — it is where a denied request
 * lands, so it cannot itself require permission. The root page (/) is
 * exempt too: it has no content of its own, only a role-based redirect, and
 * calls getCurrentUser() rather than requireSession() so an unauthenticated
 * visit redirects to /login instead of throwing.
 */

const appDir = join(__dirname, "..", "src", "app");

function collectRouteFiles(dir: string, matcher: RegExp): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      results.push(...collectRouteFiles(full, matcher));
    } else if (matcher.test(entry)) {
      results.push(full);
    }
  }
  return results;
}

const EXEMPT_SUBSTRINGS = [
  join("app", "(auth)", "login", "page.tsx"),
  join("app", "forbidden", "page.tsx"),
  join("app", "page.tsx"),
];

function isExempt(path: string): boolean {
  return EXEMPT_SUBSTRINGS.some((s) => path.endsWith(s));
}

describe("route guards", () => {
  const pageFiles = collectRouteFiles(appDir, /^page\.tsx$/);
  const routeFiles = collectRouteFiles(appDir, /^route\.ts$/);
  const guardedFiles = [...pageFiles, ...routeFiles].filter((f) => !isExempt(f));

  it("found at least the pages that exist today (sanity check on the walker itself)", () => {
    // Guards against the walker silently matching zero files after a future
    // directory rename.
    expect(pageFiles.length).toBeGreaterThan(0);
  });

  it.each(guardedFiles.map((f) => ({ file: f })))(
    "$file calls a session or permission guard",
    ({ file }) => {
      const source = readFileSync(file, "utf8");
      const callsGuard = [
        /requireSession\s*\(/,
        /requirePermission\s*\(/,
        /requireAction\s*\(/,
        /requireApiSession\s*\(/,
        /requireApiPermission\s*\(/,
        /requireApiAction\s*\(/,
      ].some((pattern) => pattern.test(source));
      expect(
        callsGuard,
        `${file} does not call any of requireSession()/requirePermission()/requireAction()/requireApiSession()/requireApiPermission()/requireApiAction()`,
      ).toBe(true);
    },
  );

  it("exempted files are exactly root, login and forbidden, nothing more", () => {
    const allFiles = [...pageFiles, ...routeFiles];
    const exempted = allFiles.filter(isExempt);
    expect(exempted).toHaveLength(3);
  });
});
