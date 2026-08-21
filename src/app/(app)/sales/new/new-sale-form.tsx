"use client";

import { useActionState, useMemo, useReducer } from "react";
import { createSaleAction, type SaleFormState } from "./actions";
import { calculateSale, MAX_SALE_LINES, type DiscountType } from "@/lib/sales/calc";
import { validateQuantity } from "@/lib/validation/quantity";
import { ErrorSummary } from "@/components/ui/error-summary";
import { BlockingBanner } from "@/components/ui/blocking-banner";
import { Button } from "@/components/ui/button";
import { SaleLineRow } from "./sale-line-row";
import { SaleTotals } from "./sale-totals";

export interface SaleFormProduct {
  id: string;
  name: string;
  unit: "KG" | "PIECE";
  wholesalePriceMinor: number | null;
  retailPriceMinor: number | null;
  /** Minimum order quantity for a WHOLESALE_B2B line, in milli-units; null means no minimum. */
  wholesaleMinQtyMilli: number | null;
  stockMilli: number;
}

export interface SaleFormCustomer {
  id: string;
  name: string;
}

interface DraftLine {
  productId: string;
  quantity: string;
  lineDiscountType: DiscountType;
  lineDiscountValue: string;
}

interface FormState {
  customerType: "WHOLESALE_B2B" | "RETAIL_B2C";
  customerId: string;
  invoiceNumber: string;
  saleDate: string;
  lines: DraftLine[];
  totalDiscountType: DiscountType;
  totalDiscountValue: string;
}

type Action =
  | { type: "SET_CUSTOMER_TYPE"; value: "WHOLESALE_B2B" | "RETAIL_B2C" }
  | { type: "SET_CUSTOMER"; value: string }
  | { type: "SET_INVOICE_NUMBER"; value: string }
  | { type: "SET_DATE"; value: string }
  | { type: "ADD_LINE" }
  | { type: "REMOVE_LINE"; index: number }
  | { type: "SET_LINE_PRODUCT"; index: number; value: string }
  | { type: "SET_LINE_QTY"; index: number; value: string }
  | { type: "SET_LINE_DISCOUNT"; index: number; discountType: DiscountType; discountValue: string }
  | { type: "SET_TOTAL_DISCOUNT"; discountType: DiscountType; discountValue: string };

function emptyLine(): DraftLine {
  return { productId: "", quantity: "", lineDiscountType: "PERCENTAGE", lineDiscountValue: "0" };
}

function reducer(state: FormState, action: Action): FormState {
  switch (action.type) {
    case "SET_CUSTOMER_TYPE":
      // RF-14: switching to Retail clears the customer selection — a
      // Retail sale carries zero additional customer fields. Invoice
      // number is B2B-only for the same reason, so it is cleared alongside.
      return {
        ...state,
        customerType: action.value,
        customerId: action.value === "RETAIL_B2C" ? "" : state.customerId,
        invoiceNumber: action.value === "RETAIL_B2C" ? "" : state.invoiceNumber,
      };
    case "SET_CUSTOMER":
      return { ...state, customerId: action.value };
    case "SET_INVOICE_NUMBER":
      return { ...state, invoiceNumber: action.value };
    case "SET_DATE":
      return { ...state, saleDate: action.value };
    case "ADD_LINE":
      return state.lines.length >= MAX_SALE_LINES ? state : { ...state, lines: [...state.lines, emptyLine()] };
    case "REMOVE_LINE":
      return { ...state, lines: state.lines.filter((_, i) => i !== action.index) };
    case "SET_LINE_PRODUCT":
      return {
        ...state,
        lines: state.lines.map((l, i) => (i === action.index ? { ...l, productId: action.value } : l)),
      };
    case "SET_LINE_QTY":
      return {
        ...state,
        lines: state.lines.map((l, i) => (i === action.index ? { ...l, quantity: action.value } : l)),
      };
    case "SET_LINE_DISCOUNT":
      return {
        ...state,
        lines: state.lines.map((l, i) =>
          i === action.index
            ? { ...l, lineDiscountType: action.discountType, lineDiscountValue: action.discountValue }
            : l,
        ),
      };
    case "SET_TOTAL_DISCOUNT":
      return { ...state, totalDiscountType: action.discountType, totalDiscountValue: action.discountValue };
  }
}

const initialActionState: SaleFormState = { status: "idle" };

export interface SaleFormInitialValues {
  customerType: "WHOLESALE_B2B" | "RETAIL_B2C";
  customerId: string;
  invoiceNumber: string;
  saleDate: string;
  lines: Array<{
    productId: string;
    quantity: string;
    lineDiscountType: DiscountType;
    lineDiscountValue: string;
  }>;
  totalDiscountType: DiscountType;
  totalDiscountValue: string;
}

/**
 * Shared by /sales/new and /sales/[id]/edit: `action` and `initialValues`
 * are the only two things that differ between registering a fresh sale and
 * editing an existing one — everything else (line state, live totals, the
 * discount cascade preview) is identical, so this is one component rather
 * than two near-duplicates.
 */
export function NewSaleForm({
  products,
  customers,
  today,
  action = createSaleAction,
  initialValues,
  submitLabel = "Register sale",
  pendingLabel = "Registering…",
}: {
  products: SaleFormProduct[];
  customers: SaleFormCustomer[];
  today: string;
  action?: (prev: SaleFormState, formData: FormData) => Promise<SaleFormState>;
  initialValues?: SaleFormInitialValues;
  submitLabel?: string;
  pendingLabel?: string;
}) {
  const [state, dispatch] = useReducer(
    reducer,
    initialValues ?? {
      customerType: "WHOLESALE_B2B",
      customerId: "",
      invoiceNumber: "",
      saleDate: today,
      lines: [emptyLine()],
      totalDiscountType: "PERCENTAGE",
      totalDiscountValue: "0",
    },
  );
  const [actionState, formAction, isPending] = useActionState(action, initialActionState);

  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  // Derived, not stored: the live preview recomputes on every render from
  // the current draft. The server recomputes independently in createSale()
  // and its result is authoritative — this is only ever a preview.
  const preview = useMemo(() => {
    const calcLines = state.lines.map((line) => {
      const product = productById.get(line.productId);
      const priceMinor = product
        ? state.customerType === "WHOLESALE_B2B"
          ? product.wholesalePriceMinor
          : product.retailPriceMinor
        : null;
      const quantityResult = product ? validateQuantity(line.quantity, product.unit) : { valid: false as const };
      // lineDiscountValue is already in the discount's target unit — 0-100
      // for PERCENTAGE, minor units (tambala) for FIXED_AMOUNT — because
      // DiscountInput's onChange reports it that way (see its module
      // comment). Re-parsing a FIXED_AMOUNT value through parseMoneyInput
      // here would treat an already-converted minor-units number as raw
      // decimal-MWK text and convert it a second time.
      const discountValue = Number(line.lineDiscountValue) || 0;

      return {
        unitPriceMinor: priceMinor ?? 0,
        quantityMilli: quantityResult.valid ? quantityResult.milliUnits! : 0,
        discount: { type: line.lineDiscountType, value: discountValue },
      };
    });

    // Same reasoning as lineDiscountValue above: already the target unit.
    const totalDiscountValue = Number(state.totalDiscountValue) || 0;

    return calculateSale({
      lines: calcLines,
      totalDiscount: { type: state.totalDiscountType, value: totalDiscountValue },
    });
  }, [state, productById]);

  const fieldErrors = actionState.status === "error" ? actionState.fieldErrors : {};
  const summaryErrors =
    actionState.status === "error"
      ? [
          ...actionState.formErrors.map((message) => ({ message })),
          ...Object.entries(actionState.fieldErrors).flatMap(([field, messages]) =>
            messages.map((message) => ({ message, fieldId: field })),
          ),
        ]
      : [];

  return (
    <form action={formAction} className="flex flex-col gap-6">
      <ErrorSummary errors={summaryErrors} />

      <input type="hidden" name="lineCount" value={state.lines.length} />

      <div className="grid max-w-lg grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium">Customer type</label>
          <div role="group" aria-label="Customer type" className="inline-flex rounded border border-border-subtle text-sm">
            <button
              type="button"
              aria-pressed={state.customerType === "WHOLESALE_B2B"}
              onClick={() => dispatch({ type: "SET_CUSTOMER_TYPE", value: "WHOLESALE_B2B" })}
              className={`px-3 py-2 ${state.customerType === "WHOLESALE_B2B" ? "bg-accent text-white" : ""}`}
            >
              Wholesale / B2B
            </button>
            <button
              type="button"
              aria-pressed={state.customerType === "RETAIL_B2C"}
              onClick={() => dispatch({ type: "SET_CUSTOMER_TYPE", value: "RETAIL_B2C" })}
              className={`px-3 py-2 ${state.customerType === "RETAIL_B2C" ? "bg-accent text-white" : ""}`}
            >
              Retail / B2C
            </button>
          </div>
          <input type="hidden" name="customerType" value={state.customerType} />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="customerId" className="text-sm font-medium">
            Customer
          </label>
          <select
            id="customerId"
            name="customerId"
            disabled={state.customerType === "RETAIL_B2C"}
            value={state.customerId}
            onChange={(e) => dispatch({ type: "SET_CUSTOMER", value: e.target.value })}
            aria-invalid={!!fieldErrors.customerId}
            className="w-full rounded border border-border-subtle px-3 py-2 text-sm disabled:opacity-50"
          >
            <option value="">Select a customer…</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          {fieldErrors.customerId && (
            <p className="text-xs text-danger">{fieldErrors.customerId.join(", ")}</p>
          )}
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="invoiceNumber" className="text-sm font-medium">
            Invoice n.
          </label>
          <input
            id="invoiceNumber"
            name="invoiceNumber"
            type="text"
            maxLength={30}
            disabled={state.customerType === "RETAIL_B2C"}
            value={state.invoiceNumber}
            onChange={(e) => dispatch({ type: "SET_INVOICE_NUMBER", value: e.target.value })}
            aria-invalid={!!fieldErrors.invoiceNumber}
            className="w-full rounded border border-border-subtle px-3 py-2 text-sm disabled:opacity-50"
          />
          {fieldErrors.invoiceNumber && (
            <p className="text-xs text-danger">{fieldErrors.invoiceNumber.join(", ")}</p>
          )}
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="saleDate" className="text-sm font-medium">
            Date
          </label>
          <input
            id="saleDate"
            name="saleDate"
            type="date"
            value={state.saleDate}
            onChange={(e) => dispatch({ type: "SET_DATE", value: e.target.value })}
            aria-invalid={!!fieldErrors.saleDate}
            className="w-full rounded border border-border-subtle px-3 py-2 text-sm"
          />
          <p className="text-xs text-muted">Format: dd/mm/yyyy</p>
          {fieldErrors.saleDate && <p className="text-xs text-danger">{fieldErrors.saleDate.join(", ")}</p>}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        {state.lines.map((line, index) => (
          <SaleLineRow
            key={index}
            index={index}
            line={line}
            products={products}
            customerType={state.customerType}
            calc={preview.lines[index]}
            fieldErrors={fieldErrors}
            onProductChange={(value) => dispatch({ type: "SET_LINE_PRODUCT", index, value })}
            onQuantityChange={(value) => dispatch({ type: "SET_LINE_QTY", index, value })}
            onDiscountChange={(discountType, discountValue) =>
              dispatch({ type: "SET_LINE_DISCOUNT", index, discountType, discountValue })
            }
            onRemove={state.lines.length > 1 ? () => dispatch({ type: "REMOVE_LINE", index }) : undefined}
          />
        ))}

        {state.lines.length >= MAX_SALE_LINES ? (
          <BlockingBanner
            variant="info"
            title="Line limit reached"
            reason={`A sale cannot have more than ${MAX_SALE_LINES} lines.`}
          />
        ) : (
          <button
            type="button"
            onClick={() => dispatch({ type: "ADD_LINE" })}
            className="self-start rounded border border-border-subtle px-3 py-1.5 text-sm hover:bg-surface"
          >
            + Add line
          </button>
        )}
      </div>

      <SaleTotals
        preview={preview}
        totalDiscountType={state.totalDiscountType}
        totalDiscountValue={state.totalDiscountValue}
        subtotalMinor={preview.subtotalMinor}
        onTotalDiscountChange={(discountType, discountValue) =>
          dispatch({ type: "SET_TOTAL_DISCOUNT", discountType, discountValue })
        }
        fieldErrors={fieldErrors}
      />

      <div>
        <Button type="submit" pending={isPending}>
          {isPending ? pendingLabel : submitLabel}
        </Button>
      </div>
    </form>
  );
}
