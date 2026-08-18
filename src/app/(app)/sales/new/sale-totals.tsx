"use client";

import { DiscountInput } from "@/components/ui/discount-input";
import { Money } from "@/components/ui/money";
import type { CalcSaleResult, DiscountType } from "@/lib/sales/calc";

export function SaleTotals({
  preview,
  totalDiscountType,
  totalDiscountValue,
  subtotalMinor,
  onTotalDiscountChange,
  fieldErrors,
}: {
  preview: CalcSaleResult;
  totalDiscountType: DiscountType;
  totalDiscountValue: string;
  subtotalMinor: number;
  onTotalDiscountChange: (type: DiscountType, value: string) => void;
  fieldErrors: Record<string, string[]>;
}) {
  return (
    <div className="flex max-w-sm flex-col gap-3 self-end rounded border border-border-subtle p-4">
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted">Subtotal</span>
        <span className="tabular">
          <Money valueMinor={preview.subtotalMinor} />
        </span>
      </div>

      <DiscountInput
        idPrefix="total"
        namePrefix="totalDiscount"
        type={totalDiscountType}
        value={Number(totalDiscountValue) || 0}
        onChange={(type, value) => onTotalDiscountChange(type, String(value))}
        maxFixedMinor={subtotalMinor}
        errors={fieldErrors.totalDiscountValue}
      />

      <div className="flex items-center justify-between border-t border-border-subtle pt-3 text-base font-semibold">
        <span>Total</span>
        <span className="tabular">
          <Money valueMinor={preview.netTotalMinor} />
        </span>
      </div>
    </div>
  );
}
