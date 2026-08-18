"use client";

import { useState, useTransition } from "react";
import { adjustStockAction } from "./actions";
import type { UnitOfMeasure } from "@prisma/client";

export function AdjustStockButton({
  productId,
  productName,
  unit,
  currentQuantity,
}: {
  productId: string;
  productName: string;
  unit: UnitOfMeasure;
  currentQuantity: string;
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(currentQuantity);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await adjustStockAction(productId, value);
      if (result.status === "error") {
        setError(result.message);
      } else {
        setOpen(false);
      }
    });
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-xs text-accent underline">
        Adjust
      </button>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-2">
        <label htmlFor={`adjust-${productId}`} className="sr-only">
          New quantity for {productName}
        </label>
        <input
          id={`adjust-${productId}`}
          type="text"
          inputMode="decimal"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          step={unit === "PIECE" ? "1" : "0.001"}
          aria-invalid={error !== null}
          className="w-24 rounded border border-border-subtle px-2 py-1 text-right text-sm tabular"
        />
        <button
          type="submit"
          disabled={isPending}
          className="rounded border border-border-subtle px-2 py-1 text-xs hover:bg-surface disabled:opacity-60"
        >
          {isPending ? "Saving…" : "Save"}
        </button>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setValue(currentQuantity);
            setError(null);
          }}
          className="text-xs text-muted underline"
        >
          Cancel
        </button>
      </div>
      {error && <span className="text-xs text-danger">{error}</span>}
    </form>
  );
}
