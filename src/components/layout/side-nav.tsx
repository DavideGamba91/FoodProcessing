import Link from "next/link";
import type { Route } from "next";
import type { ComponentType } from "react";
import type { Role } from "@prisma/client";
import { navItemsFor } from "@/lib/auth/permissions";
import {
  IconPriceList,
  IconCustomers,
  IconSales,
  IconStock,
  IconExpenses,
  IconStatistics,
  IconAuditLog,
  IconUsers,
} from "@/components/ui/icons";

/**
 * Icons live here rather than on NavItem itself: permissions.constants.ts
 * is deliberately dependency-free so "use client" components (the
 * permissions editor) can import its labels without pulling anything else
 * in. Attaching icon components to that table would drag lucide into every
 * one of its consumers.
 *
 * A missing entry renders the item without an icon rather than crashing,
 * so adding a nav item cannot break the sidebar.
 */
const NAV_ICONS: Record<string, ComponentType<{ size?: number; className?: string }>> = {
  "/price-list": IconPriceList,
  "/customers": IconCustomers,
  "/sales": IconSales,
  "/stock": IconStock,
  "/expenses": IconExpenses,
  "/statistics": IconStatistics,
  "/audit-log": IconAuditLog,
  "/users": IconUsers,
};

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
      {items.map((item) => {
        const Icon = NAV_ICONS[item.href];
        return (
          <Link
            key={item.href}
            href={item.href as Route}
            className="flex items-center gap-3 rounded px-3 py-2 text-sm text-white/80 transition-colors hover:bg-white/10 hover:text-white"
          >
            {Icon && <Icon size={16} aria-hidden="true" />}
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
