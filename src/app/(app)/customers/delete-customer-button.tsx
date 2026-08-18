"use client";

import { useState, useTransition } from "react";
import { deleteCustomerAction } from "./actions";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

export function DeleteCustomerButton({ customerId, name }: { customerId: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleConfirm() {
    setOpen(false);
    startTransition(async () => {
      const result = await deleteCustomerAction(customerId);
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
        title="Delete customer"
        message={`Delete "${name}"? This cannot be undone.`}
        confirmLabel="Delete"
        destructive
        onConfirm={handleConfirm}
        onCancel={() => setOpen(false)}
      />
    </>
  );
}
