"use client";

import { QuantityInput } from "@/components/ui/quantity-input";
import { DiscountInput } from "@/components/ui/discount-input";
import { Money } from "@/components/ui/money";
import type { DiscountType, CalcLineResult } from "@/lib/sales/calc";
import { validateQuantity } from "@/lib/validation/quantity";
import type { SaleFormProduct } from "./new-sale-form";

interface DraftLine {
  productId: string;
  quantity: string;
  lineDiscountType: DiscountType;
  lineDiscountValue: string;
}

export function SaleLineRow({
  index,
  line,
  products,
  customerType,
  calc,
  fieldErrors,
  onProductChange,
  onQuantityChange,
  onDiscountChange,
  onRemove,
}: {
  index: number;
  line: DraftLine;
  products: SaleFormProduct[];
  customerType: "WHOLESALE_B2B" | "RETAIL_B2C";
  calc: CalcLineResult | undefined;
  fieldErrors: Record<string, string[]>;
  onProductChange: (value: string) => void;
  onQuantityChange: (value: string) => void;
  onDiscountChange: (type: DiscountType, value: string) => void;
  onRemove?: (() => void) | undefined;
}) {
  const product = products.find((p) => p.id === line.productId);
  const price = product
    ? customerType === "WHOLESALE_B2B"
      ? product.wholesalePriceMinor
      : product.retailPriceMinor
    : null;

  const quantityResult = product ? validateQuantity(line.quantity, product.unit) : null;
  const exceedsStock =
    product && quantityResult?.valid && quantityResult.milliUnits! > product.stockMilli;

  const prefix = `lines.${index}`;

  return (
    <div className="rounded border border-border-subtle p-3">
      <div className="flex items-start gap-3">
        <div className="flex flex-1 flex-col gap-1">
          <label htmlFor={`${prefix}-product`} className="text-sm font-medium">
            Product
          </label>
          <select
            id={`${prefix}-product`}
            name={`${prefix}.productId`}
            value={line.productId}
            onChange={(e) => onProductChange(e.target.value)}
            aria-invalid={!!fieldErrors[`${prefix}.productId`]}
            className="rounded border border-border-subtle px-3 py-2 text-sm"
          >
            <option value="">Select a product…</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          {fieldErrors[`${prefix}.productId`] && (
            <p id={`${prefix}.productId`} className="text-xs text-danger">
              {fieldErrors[`${prefix}.productId`]!.join(", ")}
            </p>
          )}
          {product && price === null && (
            <p className="text-xs text-danger">
              No {customerType === "WHOLESALE_B2B" ? "wholesale" : "retail"} price defined for {product.name}
            </p>
          )}
        </div>

        {product && (
          <QuantityInput
            id={`${prefix}-quantity`}
            name={`${prefix}.quantity`}
            label="Quantity"
            unit={product.unit}
            defaultValue={line.quantity}
            max={product.stockMilli}
            onRawChange={onQuantityChange}
            errors={fieldErrors[`${prefix}.quantity`]}
          />
        )}

        <DiscountInput
          idPrefix={prefix}
          namePrefix={`${prefix}.lineDiscount`}
          type={line.lineDiscountType}
          value={Number(line.lineDiscountValue) || 0}
          onChange={(type, value) => onDiscountChange(type, String(value))}
          maxFixedMinor={calc?.grossMinor ?? 0}
          errors={fieldErrors[`${prefix}.lineDiscountValue`]}
        />

        <div className="flex flex-col items-end gap-1 pt-6">
          <span className="text-sm font-medium tabular">
            {calc ? <Money valueMinor={calc.netMinor} /> : "—"}
          </span>
          {onRemove && (
            <button type="button" onClick={onRemove} className="text-xs text-danger underline">
              Remove
            </button>
          )}
        </div>
      </div>

      {exceedsStock && product && (
        <p className="mt-2 rounded border border-warn-border bg-warn-surface px-2 py-1 text-xs text-warn">
          Requested quantity exceeds the {(product.stockMilli / (product.unit === "KG" ? 1000 : 1000)).toFixed(product.unit === "KG" ? 3 : 0)} {product.unit === "KG" ? "kg" : "pc"} currently available.
        </p>
      )}
    </div>
  );
}
