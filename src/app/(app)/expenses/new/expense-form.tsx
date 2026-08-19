"use client";

import { useActionState, useState } from "react";
import { createExpenseAction, type ExpenseFormState } from "./actions";
import { FormField } from "@/components/ui/form-field";
import { DateField } from "@/components/ui/date-field";
import { MoneyInput } from "@/components/ui/money-input";
import { ErrorSummary } from "@/components/ui/error-summary";
import { Button } from "@/components/ui/button";

interface CategoryOption {
  id: string;
  name: string;
}

const initialState: ExpenseFormState = { status: "idle" };

/**
 * RF-19: the type toggle drives which fields are required — description
 * for a general expense, employee name + monthly period for a salary. Both
 * always take date, amount and (for general) category; a salary's category
 * defaults server-side, so it is not asked for here.
 */
export function ExpenseForm({ categories }: { categories: CategoryOption[] }) {
  const [state, formAction, isPending] = useActionState(createExpenseAction, initialState);
  const [type, setType] = useState<"GENERAL" | "SALARY">("GENERAL");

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

      <div className="flex flex-col gap-1">
        <label className="text-sm font-medium">Expense type</label>
        <div role="group" aria-label="Expense type" className="inline-flex rounded border border-border-subtle text-sm">
          <button
            type="button"
            aria-pressed={type === "GENERAL"}
            onClick={() => setType("GENERAL")}
            className={`px-3 py-2 ${type === "GENERAL" ? "bg-accent text-white" : ""}`}
          >
            General expense
          </button>
          <button
            type="button"
            aria-pressed={type === "SALARY"}
            onClick={() => setType("SALARY")}
            className={`px-3 py-2 ${type === "SALARY" ? "bg-accent text-white" : ""}`}
          >
            Salary
          </button>
        </div>
        <input type="hidden" name="type" value={type} />
      </div>

      {type === "GENERAL" ? (
        <FormField id="description" label="Description" required errors={fieldErrors.description}>
          <input
            id="description"
            name="description"
            type="text"
            required
            className="w-full rounded border border-border-subtle px-3 py-2 text-sm"
          />
        </FormField>
      ) : (
        <>
          <FormField id="employeeName" label="Employee name" required errors={fieldErrors.employeeName}>
            <input
              id="employeeName"
              name="employeeName"
              type="text"
              required
              className="w-full rounded border border-border-subtle px-3 py-2 text-sm"
            />
          </FormField>

          <FormField
            id="periodRef"
            label="Period"
            required
            hint="Format: mm/yyyy"
            errors={fieldErrors.periodRef}
          >
            <input
              id="periodRef"
              name="periodRef"
              type="month"
              required
              className="w-full rounded border border-border-subtle px-3 py-2 text-sm"
            />
          </FormField>
        </>
      )}

      <DateField id="date" name="date" label="Date" required errors={fieldErrors.date} />

      <MoneyInput id="amount" name="amount" label="Amount" valueMinor={0} required errors={fieldErrors.amount} />

      {type === "GENERAL" && (
        <FormField id="categoryId" label="Category" required errors={fieldErrors.categoryId}>
          <select
            id="categoryId"
            name="categoryId"
            required
            className="w-full rounded border border-border-subtle px-3 py-2 text-sm"
          >
            <option value="">Select a category…</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </FormField>
      )}

      <Button type="submit" pending={isPending}>
        {isPending ? "Recording…" : "Record expense"}
      </Button>
    </form>
  );
}
