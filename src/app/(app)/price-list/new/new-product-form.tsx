"use client";

import { useActionState } from "react";
import { createProductAction, type CreateProductState } from "./actions";
import { FormField } from "@/components/ui/form-field";
import { ErrorSummary } from "@/components/ui/error-summary";
import { Button } from "@/components/ui/button";

const initialState: CreateProductState = { status: "idle" };

export function NewProductForm() {
  const [state, formAction, isPending] = useActionState(createProductAction, initialState);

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

      <FormField
        id="name"
        label="Product name"
        required
        errors={state.status === "error" ? state.fieldErrors.name : undefined}
      >
        <input
          id="name"
          name="name"
          type="text"
          required
          className="w-full rounded border border-border-subtle px-3 py-2 text-sm"
        />
      </FormField>

      <FormField
        id="unit"
        label="Unit of measure"
        required
        hint="Fixed once created — used for every sale and stock movement of this product"
        errors={state.status === "error" ? state.fieldErrors.unit : undefined}
      >
        <select id="unit" name="unit" required className="w-full rounded border border-border-subtle px-3 py-2 text-sm">
          <option value="KG">kg</option>
          <option value="PIECE">piece</option>
        </select>
      </FormField>

      <Button type="submit" pending={isPending}>
        {isPending ? "Creating…" : "Create product"}
      </Button>
    </form>
  );
}
