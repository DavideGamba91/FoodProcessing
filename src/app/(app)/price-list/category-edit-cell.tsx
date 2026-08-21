"use client";

import { useState, useTransition } from "react";
import { updateCategoryAction } from "./actions";

interface ProductCategoryOption {
  id: string;
  name: string;
}

/**
 * Requested extension: the Administrator may reassign a product's category
 * after creation. Same always-editable-field-plus-Save-button pattern as
 * MinQtyEditRow/PriceEditRow — one field, one save, one round trip.
 */
export function CategoryEditCell({
  productId,
  categoryId,
  categories,
}: {
  productId: string;
  categoryId: string;
  categories: ProductCategoryOption[];
}) {
  const [value, setValue] = useState(categoryId);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleSave() {
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const result = await updateCategoryAction(productId, value);
      if (result.status === "error") {
        setError(result.message);
      } else {
        setSaved(true);
      }
    });
  }

  return (
    <div className="flex items-center gap-2">
      <select
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          setSaved(false);
        }}
        aria-label="Product category"
        aria-invalid={error !== null}
        className="rounded border border-border-subtle px-2 py-1 text-sm"
      >
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={handleSave}
        disabled={isPending || value === categoryId}
        className="rounded border border-border-subtle px-2 py-1 text-xs hover:bg-surface disabled:opacity-60"
      >
        {isPending ? "Saving…" : "Save"}
      </button>
      {saved && <span className="text-xs text-success">Saved</span>}
      {error && <span className="text-xs text-danger">{error}</span>}
    </div>
  );
}
