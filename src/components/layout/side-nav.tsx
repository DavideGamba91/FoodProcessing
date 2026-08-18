import Link from "next/link";
import type { Route } from "next";
import type { Role } from "@prisma/client";
import { navItemsFor } from "@/lib/auth/permissions";

/**
 * Renders only the items a role can at least read. This is UX, not the
 * security boundary — hiding a link does not, by itself, protect the page it
 * points to. The corresponding page.tsx enforces that (see guard.ts).
 *
 * navItemsFor's hrefs come from the fixed NAV_ITEMS table in permissions.ts,
 * not from arbitrary input, so the cast past typedRoutes here is safe.
 */
export async function SideNav({ role }: { role: Role }) {
  const items = await navItemsFor(role);

  return (
    <nav aria-label="Main navigation" className="flex flex-col gap-1 p-4">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href as Route}
          className="rounded px-3 py-2 text-sm hover:bg-surface"
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
