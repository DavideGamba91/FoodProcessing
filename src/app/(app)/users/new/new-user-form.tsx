"use client";

import { useActionState } from "react";
import { createUserAction, type CreateUserState } from "../actions";
import { FormField } from "@/components/ui/form-field";
import { ErrorSummary } from "@/components/ui/error-summary";
import { Button } from "@/components/ui/button";
import { ROLE_LABELS } from "@/lib/auth/permissions.constants";
import { Role } from "@prisma/client";

const initialState: CreateUserState = { status: "idle" };
const ROLES = Object.values(Role);

export function NewUserForm() {
  const [state, formAction, isPending] = useActionState(createUserAction, initialState);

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

      <FormField id="username" label="Username" required errors={fieldErrors.username}>
        <input
          id="username"
          name="username"
          type="text"
          autoComplete="off"
          required
          className="w-full rounded border border-border-subtle px-3 py-2 text-sm"
        />
      </FormField>

      <FormField id="password" label="Password" required hint="At least 8 characters" errors={fieldErrors.password}>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          className="w-full rounded border border-border-subtle px-3 py-2 text-sm"
        />
      </FormField>

      <FormField id="role" label="Role" required errors={fieldErrors.role}>
        <select id="role" name="role" required className="w-full rounded border border-border-subtle px-3 py-2 text-sm">
          {ROLES.map((role) => (
            <option key={role} value={role}>
              {ROLE_LABELS[role]}
            </option>
          ))}
        </select>
      </FormField>

      <Button type="submit" pending={isPending}>
        {isPending ? "Creating…" : "Create user"}
      </Button>
    </form>
  );
}
