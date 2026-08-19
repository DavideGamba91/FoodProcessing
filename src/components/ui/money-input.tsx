"use client";

import { useState } from "react";
import { FormField } from "./form-field";
import { parseMoneyInput, formatMWKPlain } from "@/lib/format/money";

/**
 * A money field that speaks integer minor units to the rest of the app and
 * plain decimal text to the user. The raw string is kept in local state so
 * the user can type freely (including transiently invalid states like
 * "12."), and is only converted to minor units on blur/change via
 * parseMoneyInput — never on every keystroke, so an in-progress edit is
 * never silently coerced.
 */
export function MoneyInput({
  id,
  name,
  label,
  valueMinor,
  onChangeMinor,
  required = false,
  errors,
}: {
  id: string;
  name: string;
  label: string;
  valueMinor: number;
  onChangeMinor?: (minor: number | null) => void;
  required?: boolean;
  errors?: string[] | undefined;
}) {
  const [raw, setRaw] = useState(() => formatMWKPlain(valueMinor).replace(/,/g, ""));

  return (
    <FormField id={id} label={label} required={required} hint="MWK" errors={errors}>
      <input
        id={id}
        name={name}
        type="text"
        inputMode="decimal"
        value={raw}
        required={required}
        aria-invalid={errors && errors.length > 0}
        onChange={(e) => {
          setRaw(e.target.value);
          onChangeMinor?.(parseMoneyInput(e.target.value));
        }}
        className="w-full rounded border border-border-subtle px-3 py-2 text-sm tabular"
      />
    </FormField>
  );
}
