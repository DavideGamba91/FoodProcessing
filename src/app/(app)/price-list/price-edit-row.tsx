"use client";

import { useState, useTransition } from "react";
import { updatePriceAction } from "./actions";

/**
 * RF-01: PUT /api/products/{id}/prices takes exactly one (customerType,
 * price) pair, so each of a product's two prices gets its own save button
 * rather than one combined form — that keeps every save a single round
 * trip instead of inventing a batch shape the SDD does not define.
 */
export function PriceEditRow({
  productId,
  customerType,
  currentMinor,
}: {
  productId: string;
  customerType: "WHOLESALE_B2B" | "RETAIL_B2C";
  currentMinor: number | null;
}) {
  const [value, setValue] = useState(currentMinor !== null ? (currentMinor / 100).toFixed(2) : "");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleSave() {
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const result = await updatePriceAction(productId, customerType, value);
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
        onChange={(e) => {
          setValue(e.target.value);
          setSaved(false);
        }}
        aria-label={`${customerType} price`}
        aria-invalid={error !== null}
        className="w-28 rounded border border-border-subtle px-2 py-1 text-right text-sm tabular"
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
