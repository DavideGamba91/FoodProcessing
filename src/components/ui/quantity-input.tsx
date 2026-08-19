"use client";

import { useState } from "react";
import type { UnitOfMeasure } from "@prisma/client";
import { FormField } from "./form-field";
import { validateQuantity, formatQuantity } from "@/lib/validation/quantity";

/**
 * RF-08: step and decimal precision follow the product's fixed unit —
 * integer only for PIECE, up to 3 decimals for KG. The raw string is kept
 * in local state (see the note in MoneyInput on why); conversion to
 * milli-units and validation both go through validateQuantity, the same
 * function the server uses, so client and server can't disagree on what
 * counts as valid.
 */
export function QuantityInput({
  id,
  name,
  label,
  unit,
  defaultValue = "",
  onChangeMilli,
  onRawChange,
  max,
  required = false,
  errors,
}: {
  id: string;
  name: string;
  label: string;
  unit: UnitOfMeasure;
  defaultValue?: string;
  onChangeMilli?: (milli: number | null) => void;
  /** Reports the raw input text on every change — for callers (e.g. a live
   * totals preview) that need to re-run their own validation/calculation
   * against the in-progress value rather than just the parsed milli-units. */
  onRawChange?: (raw: string) => void;
  /** Milli-units; when present, renders an "Available: ..." hint. */
  max?: number;
  required?: boolean;
  errors?: string[] | undefined;
}) {
  const [raw, setRaw] = useState(defaultValue);

  const step = unit === "PIECE" ? "1" : "0.001";
  const hint = max !== undefined ? `Available: ${formatQuantity(max, unit)}` : unit === "PIECE" ? "Whole units" : "Up to 3 decimals";

  return (
    <FormField id={id} label={label} required={required} hint={hint} errors={errors}>
      <input
        id={id}
        name={name}
        type="text"
        inputMode="decimal"
        step={step}
        value={raw}
        required={required}
        aria-invalid={errors && errors.length > 0}
        onChange={(e) => {
          setRaw(e.target.value);
          onRawChange?.(e.target.value);
          const result = validateQuantity(e.target.value, unit);
          onChangeMilli?.(result.valid ? result.milliUnits! : null);
        }}
        className="w-full rounded border border-border-subtle px-3 py-2 text-sm tabular"
      />
    </FormField>
  );
}
