"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteSaleAction } from "./new/actions";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

/**
 * Requested extension beyond the SDD: an authorized role may delete a sale
 * outright, restoring its stock impact. `redirectOnSuccess` is used from
 * the sale detail page (there is no list to stay on after the row it shows
 * is gone); omitted from the sales list page, where a row simply
 * disappears from the current view via revalidation.
 */
export function DeleteSaleButton({ saleId, redirectOnSuccess = false }: { saleId: string; redirectOnSuccess?: boolean }) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  function handleConfirm() {
    setOpen(false);
    startTransition(async () => {
      const result = await deleteSaleAction(saleId);
      if (result.status === "error") {
        setError(result.message);
      } else if (redirectOnSuccess) {
        router.push("/sales");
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
        title="Delete sale"
        message={`Delete Sale #${saleId}? Stock will be restored for every line. This cannot be undone.`}
        confirmLabel="Delete"
        destructive
        onConfirm={handleConfirm}
        onCancel={() => setOpen(false)}
      />
    </>
  );
}
