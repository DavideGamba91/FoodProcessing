"use client";

import { useState, useTransition } from "react";
import { deleteExpenseAction } from "./actions";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

export function DeleteExpenseButton({ expenseId, label }: { expenseId: string; label: string }) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleConfirm() {
    setOpen(false);
    startTransition(async () => {
      const result = await deleteExpenseAction(expenseId);
      if (result.status === "error") {
        setError(result.message);
      }
    });
  }

  return (
    <>
      <button
        type="button"
        disabled={isPending}
        onClick={() => setOpen(true)}
        className="text-xs text-danger underline disabled:opacity-60"
      >
        {isPending ? "Deleting…" : "Delete"}
      </button>
      {error && <p className="text-xs text-danger">{error}</p>}
      <ConfirmDialog
        open={open}
        title="Delete expense"
        message={`Delete "${label}"? This cannot be undone.`}
        confirmLabel="Delete"
        destructive
        onConfirm={handleConfirm}
        onCancel={() => setOpen(false)}
      />
    </>
  );
}
