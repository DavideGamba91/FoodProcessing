"use client";

import { useState, useTransition } from "react";
import { deactivateCategoryAction, activateCategoryAction, deleteCategoryAction } from "./actions";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

interface CategoryRow {
  id: string;
  name: string;
  active: boolean;
  _count: { expenses: number };
}

export function CategoryList({ categories }: { categories: CategoryRow[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {categories.map((c) => (
        <CategoryRow key={c.id} category={c} />
      ))}
    </ul>
  );
}

function CategoryRow({ category }: { category: CategoryRow }) {
  const [isPending, startTransition] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const expenseCount = category._count.expenses;

  function handleToggleActive() {
    startTransition(() =>
      category.active ? deactivateCategoryAction(category.id) : activateCategoryAction(category.id),
    );
  }

  function handleDeleteConfirm() {
    setConfirmOpen(false);
    startTransition(async () => {
      const result = await deleteCategoryAction(category.id);
      if (result.status === "error") {
        setDeleteError(result.message);
      }
    });
  }

  return (
    <li className="flex flex-col gap-1 rounded border border-border-subtle px-3 py-2 text-sm">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2">
          {category.name}
          {!category.active && <Badge tone="neutral">Inactive</Badge>}
        </span>
        <span className="flex items-center gap-3">
          <button
            type="button"
            disabled={isPending}
            onClick={handleToggleActive}
            className={`text-xs underline disabled:opacity-60 ${category.active ? "text-danger" : "text-success"}`}
          >
            {category.active ? "Deactivate" : "Reactivate"}
          </button>
          <button
            type="button"
            disabled={isPending || expenseCount > 0}
            title={expenseCount > 0 ? `Cannot delete — ${expenseCount} expense${expenseCount === 1 ? "" : "s"} reference this category.` : undefined}
            onClick={() => setConfirmOpen(true)}
            className="text-xs text-danger underline disabled:opacity-60 disabled:no-underline"
          >
            Delete
          </button>
        </span>
      </div>
      {deleteError && <p className="text-xs text-danger">{deleteError}</p>}
      <ConfirmDialog
        open={confirmOpen}
        title="Delete category"
        message={`Delete "${category.name}"? This cannot be undone.`}
        confirmLabel="Delete"
        destructive
        onConfirm={handleDeleteConfirm}
        onCancel={() => setConfirmOpen(false)}
      />
    </li>
  );
}
