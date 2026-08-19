"use client";

import { useActionState } from "react";
import { createCategoryAction, type CategoryFormState } from "./actions";
import { FormField } from "@/components/ui/form-field";
import { Button } from "@/components/ui/button";

const initialState: CategoryFormState = { status: "idle" };

export function NewCategoryForm() {
  const [state, formAction, isPending] = useActionState(createCategoryAction, initialState);

  return (
    <form action={formAction} className="flex max-w-sm items-end gap-2">
      <div className="flex-1">
        <FormField
          id="name"
          label="New category"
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
      </div>
      <Button type="submit" pending={isPending}>
        {isPending ? "Adding…" : "Add"}
      </Button>
    </form>
  );
}
