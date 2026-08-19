"use client";

import { useActionState, useState } from "react";
import { createStockLoadAction, type StockLoadState } from "./actions";
import { FormField } from "@/components/ui/form-field";
import { ErrorSummary } from "@/components/ui/error-summary";
import { Button } from "@/components/ui/button";

interface ProductOption {
  id: string;
  name: string;
  unit: "KG" | "PIECE";
}

const initialState: StockLoadState = { status: "idle" };

export function StockLoadForm({ products }: { products: ProductOption[] }) {
  const [state, formAction, isPending] = useActionState(createStockLoadAction, initialState);
  const [selectedProductId, setSelectedProductId] = useState(products[0]?.id ?? "");
  const selectedProduct = products.find((p) => p.id === selectedProductId);

  const fieldErrors = state.status === "error" ? state.fieldErrors : {};
  const summaryErrors =
    state.status === "error"
      ? [
          ...state.formErrors.map((message) => ({ message })),
          ...Object.entries(state.fieldErrors).flatMap(([field, messages]) =>
            messages.map((message) => ({ message, fieldId: field })),
          ),
        ]
      : [];

  return (
    <form action={formAction} className="flex max-w-sm flex-col gap-4">
      <ErrorSummary errors={summaryErrors} />

      <FormField id="productId" label="Product" required errors={fieldErrors.productId}>
        <select
          id="productId"
          name="productId"
          required
          value={selectedProductId}
          onChange={(e) => setSelectedProductId(e.target.value)}
          className="w-full rounded border border-border-subtle px-3 py-2 text-sm"
        >
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </FormField>

      {/* RF-18: unit is fixed to the product's own unit, not a free choice —
          this input exists only so the server can verify the two agree. */}
      <input type="hidden" name="unit" value={selectedProduct?.unit ?? "KG"} />

      <FormField
        id="quantity"
        label="Quantity"
        required
        hint={selectedProduct?.unit === "PIECE" ? "Whole units" : "Up to 3 decimals"}
        errors={fieldErrors.quantity}
      >
        <input
          id="quantity"
          name="quantity"
          type="text"
          inputMode="decimal"
          required
          className="w-full rounded border border-border-subtle px-3 py-2 text-sm tabular"
        />
      </FormField>

      <Button type="submit" pending={isPending}>
        {isPending ? "Recording…" : "Record load"}
      </Button>
    </form>
  );
}
