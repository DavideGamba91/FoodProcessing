"use client";

import { useState } from "react";
import type { DiscountType } from "@/lib/sales/calc";
import { FormField } from "./form-field";
import { formatMWKPlain, parseMoneyInput } from "@/lib/format/money";

/**
 * RF-05/RF-06: a discount is either a percentage (0-100) or a fixed MWK
 * amount, never both at once. Switching the type resets the value to 0
 * rather than reinterpreting the existing number — "10" meaning 10% must
 * never silently become MWK 10 (or vice versa) just because the toggle
 * moved. `maxFixedMinor` is the ceiling shown/enforced in FIXED_AMOUNT mode
 * (a line's gross, or the sale's subtotal); percentage mode is always
 * bounded to 0-100 regardless of that value.
 */
export function DiscountInput({
  idPrefix,
  namePrefix,
  type,
  value,
  onChange,
  maxFixedMinor,
  errors,
}: {
  idPrefix: string;
  namePrefix: string;
  type: DiscountType;
  value: number;
  onChange: (type: DiscountType, value: number) => void;
  maxFixedMinor: number;
  errors?: string[] | undefined;
}) {
  const [raw, setRaw] = useState(String(value));

  const typeId = `${idPrefix}-discount-type`;
  const valueId = `${idPrefix}-discount-value`;

  function handleTypeChange(nextType: DiscountType) {
    setRaw("0");
    onChange(nextType, 0);
  }

  function handleValueChange(nextRaw: string) {
    setRaw(nextRaw);
    if (type === "PERCENTAGE") {
      const parsed = Number(nextRaw);
      onChange(type, Number.isFinite(parsed) ? parsed : NaN);
    } else {
      const minor = parseMoneyInput(nextRaw);
      onChange(type, minor ?? NaN);
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <div role="group" aria-label="Discount type" className="inline-flex rounded border border-border-subtle text-xs">
        <button
          type="button"
          id={typeId}
          aria-pressed={type === "PERCENTAGE"}
          onClick={() => handleTypeChange("PERCENTAGE")}
          className={`px-2 py-1 ${type === "PERCENTAGE" ? "bg-accent text-white" : ""}`}
        >
          %
        </button>
        <button
          type="button"
          aria-pressed={type === "FIXED_AMOUNT"}
          onClick={() => handleTypeChange("FIXED_AMOUNT")}
          className={`px-2 py-1 ${type === "FIXED_AMOUNT" ? "bg-accent text-white" : ""}`}
        >
          MWK
        </button>
      </div>
      <input type="hidden" name={`${namePrefix}Type`} value={type} />
      <FormField
        id={valueId}
        label="Discount"
        hint={
          type === "PERCENTAGE"
            ? "0-100%"
            : `Max ${formatMWKPlain(maxFixedMinor)} MWK`
        }
        errors={errors}
      >
        <input
          id={valueId}
          name={`${namePrefix}Value`}
          type="text"
          inputMode="decimal"
          value={raw}
          aria-invalid={errors && errors.length > 0}
          onChange={(e) => handleValueChange(e.target.value)}
          className="w-full rounded border border-border-subtle px-3 py-2 text-sm tabular"
        />
      </FormField>
    </div>
  );
}
