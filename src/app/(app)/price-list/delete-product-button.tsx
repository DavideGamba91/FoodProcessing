"use client";

import { useState, useTransition } from "react";
import { deleteProductAction } from "./actions";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

/** Requested extension beyond the SDD: a product never sold may be deleted. */
export function DeleteProductButton({ productId, name }: { productId: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleConfirm() {
    setOpen(false);
    startTransition(async () => {
      const result = await deleteProductAction(productId);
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
        title="Delete product"
        message={`Delete "${name}"? This removes its price list entries and stock record. This cannot be undone.`}
        confirmLabel="Delete"
        destructive
        onConfirm={handleConfirm}
        onCancel={() => setOpen(false)}
      />
    </>
  );
}
