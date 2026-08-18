import { redirect } from "next/navigation";
import type { Route } from "next";
import { getCurrentUser } from "@/lib/auth/guard";
import { navItemsFor } from "@/lib/auth/permissions";

/**
 * No dashboard exists in the SDD, so the root route is a pure redirect: to
 * /login when unauthenticated, otherwise to the first item the role's own
 * nav list contains (navItemsFor mirrors the fixed order in permissions.ts,
 * price list first). This needs no changes as later phases add routes —
 * each new page simply becomes reachable once it exists.
 *
 * navItemsFor's hrefs come from the fixed NAV_ITEMS table in permissions.ts,
 * not from arbitrary input, so the cast past typedRoutes here is safe: every
 * href in that table is a route this codebase defines.
 */
export default async function HomePage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const [firstItem] = await navItemsFor(user.role);
  redirect((firstItem?.href ?? "/forbidden") as Route);
}
