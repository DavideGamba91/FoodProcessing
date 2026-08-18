"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAction } from "@/lib/auth/guard";
import { createSale, updateSale, deleteSale, InsufficientStockError } from "@/server/sales";
import { fieldErrorsFromZod, type FieldErrors } from "@/lib/errors";
import { parseSaleFormData } from "./form-data";

export type SaleFormState = { status: "idle" } | ({ status: "error" } & FieldErrors);

/**
 * One server action, one POST when the user presses submit — no
 * per-keystroke calls, no draft endpoint (the NFR's single round trip per
 * operation). All validation and the atomic write happen inside
 * createSale(); this action only shapes the FormData into its input and
 * maps the result back into the form's error structure.
 */
export async function createSaleAction(
  _prev: SaleFormState,
  formData: FormData,
): Promise<SaleFormState> {
  const user = await requireAction("SALES_STOCK", "CREATE");

  const parsed = parseSaleFormData(formData);
  if (!parsed.success) {
    return { status: "error", ...fieldErrorsFromZod(parsed.error) };
  }

  try {
    const result = await createSale(user, parsed.data);
    if (result.status === "error") {
      return { status: "error", formErrors: result.formErrors, fieldErrors: result.fieldErrors };
    }

    revalidatePath("/sales");
    revalidatePath("/stock");
    redirect(`/sales/${result.saleId}`);
  } catch (error) {
    if (error instanceof InsufficientStockError) {
      return { status: "error", formErrors: [error.message], fieldErrors: {} };
    }
    throw error;
  }
}

/**
 * Requested extension beyond the SDD: an authorized role may edit an
 * existing sale. Bound to the sale id at the page level (see
 * sales/[id]/edit/page.tsx), the same way updateCustomerAction is bound.
 */
export async function updateSaleAction(
  saleId: string,
  _prev: SaleFormState,
  formData: FormData,
): Promise<SaleFormState> {
  const user = await requireAction("SALES_STOCK", "UPDATE");

  const parsed = parseSaleFormData(formData);
  if (!parsed.success) {
    return { status: "error", ...fieldErrorsFromZod(parsed.error) };
  }

  try {
    const result = await updateSale(user, saleId, parsed.data);
    if (result.status === "not_found") {
      return { status: "error", formErrors: ["Sale not found"], fieldErrors: {} };
    }
    if (result.status === "error") {
      return { status: "error", formErrors: result.formErrors, fieldErrors: result.fieldErrors };
    }

    revalidatePath("/sales");
    revalidatePath("/stock");
    revalidatePath(`/sales/${saleId}`);
    redirect(`/sales/${saleId}`);
  } catch (error) {
    if (error instanceof InsufficientStockError) {
      return { status: "error", formErrors: [error.message], fieldErrors: {} };
    }
    throw error;
  }
}

export type DeleteSaleState = { status: "idle" } | { status: "error"; message: string };

/** Requested extension beyond the SDD: an authorized role may delete a sale outright. */
export async function deleteSaleAction(saleId: string): Promise<DeleteSaleState> {
  const user = await requireAction("SALES_STOCK", "DELETE");

  const result = await deleteSale(user, saleId);
  if (result.status === "error") {
    return { status: "error", message: result.message };
  }

  revalidatePath("/sales");
  revalidatePath("/stock");
  return { status: "idle" };
}
