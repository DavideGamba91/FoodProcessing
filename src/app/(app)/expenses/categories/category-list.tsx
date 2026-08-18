"use client";

import { useTransition } from "react";
import { deactivateCategoryAction } from "./actions";
import { Badge } from "@/components/ui/badge";

interface CategoryRow {
  id: string;
  name: string;
  active: boolean;
}

export function CategoryList({ categories }: { categories: CategoryRow[] }) {
  const [isPending, startTransition] = useTransition();

  return (
    <ul className="flex flex-col gap-2">
      {categories.map((c) => (
        <li key={c.id} className="flex items-center justify-between rounded border border-border-subtle px-3 py-2 text-sm">
          <span className="flex items-center gap-2">
            {c.name}
            {!c.active && <Badge tone="neutral">Inactive</Badge>}
          </span>
          {c.active && (
            <button
              type="button"
              disabled={isPending}
              onClick={() => startTransition(() => deactivateCategoryAction(c.id))}
              className="text-xs text-danger underline disabled:opacity-60"
            >
              Deactivate
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
