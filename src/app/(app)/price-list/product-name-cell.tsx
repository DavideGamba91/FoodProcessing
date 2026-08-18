"use client";

import { useState, useTransition } from "react";
import { updateProductNameAction } from "./actions";

/**
 * Requested extension beyond the SDD: a product's name may be edited
 * (unit is not — RF-08/RF-18 depend on it being fixed at creation). Same
 * inline-edit-with-its-own-save-button pattern as PriceEditRow, for the
 * same reason: one field, one save, one round trip.
 */
export function ProductNameCell({ productId, name }: { productId: string; name: string }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSave() {
    setError(null);
    startTransition(async () => {
      const result = await updateProductNameAction(productId, value);
      if (result.status === "error") {
        setError(result.message);
      } else {
        setEditing(false);
      }
    });
  }

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => {
          setValue(name);
          setEditing(true);
        }}
        className="text-left underline decoration-dotted underline-offset-2 hover:decoration-solid"
        title="Edit name"
      >
        {name}
      </button>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-label="Product name"
          aria-invalid={error !== null}
          className="w-40 rounded border border-border-subtle px-2 py-1 text-sm"
        />
        <button
          type="button"
          onClick={handleSave}
          disabled={isPending}
          className="rounded border border-border-subtle px-2 py-1 text-xs hover:bg-surface disabled:opacity-60"
        >
          {isPending ? "Saving…" : "Save"}
        </button>
        <button
          type="button"
          onClick={() => {
            setEditing(false);
            setError(null);
          }}
          className="text-xs text-muted underline"
        >
          Cancel
        </button>
      </div>
      {error && <span className="text-xs text-danger">{error}</span>}
    </div>
  );
}
