"use client";

import { useState, useTransition } from "react";
import { updateMinQuantityAction } from "./actions";
import { formatQuantity } from "@/lib/validation/quantity";
import type { UnitOfMeasure } from "@prisma/client";

/**
 * Requested extension beyond the SDD: the wholesale-only minimum order
 * quantity, edited the same way as PriceEditRow's price cell — one field,
 * one save button, one round trip. An empty field clears the minimum
 * (stored as null, meaning "no minimum") rather than saving zero.
 */
export function MinQtyEditRow({
  productId,
  unit,
  currentMilli,
}: {
  productId: string;
  unit: UnitOfMeasure;
  currentMilli: number | null;
}) {
  const [value, setValue] = useState(currentMilli !== null ? String(currentMilli / 1000) : "");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleSave() {
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const result = await updateMinQuantityAction(productId, value);
      if (result.status === "error") {
        setError(result.message);
      } else {
        setSaved(true);
      }
    });
  }

  return (
    <div className="flex items-center justify-end gap-2">
      <input
        type="text"
        inputMode="decimal"
        value={value}
        placeholder="None"
        onChange={(e) => {
          setValue(e.target.value);
          setSaved(false);
        }}
        aria-label="Minimum wholesale order quantity"
        aria-invalid={error !== null}
        title={currentMilli !== null ? `Currently ${formatQuantity(currentMilli, unit)}` : undefined}
        className="w-24 rounded border border-border-subtle px-2 py-1 text-right text-sm tabular"
      />
      <button
        type="button"
        onClick={handleSave}
        disabled={isPending}
        className="rounded border border-border-subtle px-2 py-1 text-xs hover:bg-surface disabled:opacity-60"
      >
        {isPending ? "Saving…" : "Save"}
      </button>
      {saved && <span className="text-xs text-success">Saved</span>}
      {error && <span className="text-xs text-danger">{error}</span>}
    </div>
  );
}
