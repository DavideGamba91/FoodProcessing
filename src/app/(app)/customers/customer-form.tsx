"use client";

import { useActionState } from "react";
import { FormField } from "@/components/ui/form-field";
import { ErrorSummary } from "@/components/ui/error-summary";
import { Button } from "@/components/ui/button";
import type { FieldErrors } from "@/lib/errors";

export type CustomerFormState = { status: "idle" } | ({ status: "error" } & FieldErrors);

interface CustomerDefaults {
  name?: string;
  address?: string;
  contactName?: string;
  contactEmail?: string;
  contactPhone?: string;
}

export function CustomerForm({
  action,
  defaults,
  submitLabel,
}: {
  action: (prev: CustomerFormState, formData: FormData) => Promise<CustomerFormState>;
  defaults?: CustomerDefaults;
  submitLabel: string;
}) {
  const initialState: CustomerFormState = { status: "idle" };
  const [state, formAction, isPending] = useActionState(action, initialState);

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
    <form action={formAction} className="flex max-w-md flex-col gap-4">
      <ErrorSummary errors={summaryErrors} />

      <FormField id="name" label="Customer name" required errors={fieldErrors.name}>
        <input
          id="name"
          name="name"
          type="text"
          defaultValue={defaults?.name}
          required
          className="w-full rounded border border-border-subtle px-3 py-2 text-sm"
        />
      </FormField>

      <FormField id="address" label="Address" required errors={fieldErrors.address}>
        <input
          id="address"
          name="address"
          type="text"
          defaultValue={defaults?.address}
          required
          className="w-full rounded border border-border-subtle px-3 py-2 text-sm"
        />
      </FormField>

      <FormField id="contactName" label="Contact name" required errors={fieldErrors.contactName}>
        <input
          id="contactName"
          name="contactName"
          type="text"
          defaultValue={defaults?.contactName}
          required
          className="w-full rounded border border-border-subtle px-3 py-2 text-sm"
        />
      </FormField>

      <FormField id="contactEmail" label="Contact email" required errors={fieldErrors.contactEmail}>
        <input
          id="contactEmail"
          name="contactEmail"
          type="email"
          defaultValue={defaults?.contactEmail}
          required
          className="w-full rounded border border-border-subtle px-3 py-2 text-sm"
        />
      </FormField>

      <FormField id="contactPhone" label="Contact phone" required errors={fieldErrors.contactPhone}>
        <input
          id="contactPhone"
          name="contactPhone"
          type="text"
          defaultValue={defaults?.contactPhone}
          required
          className="w-full rounded border border-border-subtle px-3 py-2 text-sm"
        />
      </FormField>

      <Button type="submit" pending={isPending}>
        {isPending ? "Saving…" : submitLabel}
      </Button>
    </form>
  );
}
