"use server";

import { revalidatePath } from "next/cache";
import { requireAction } from "@/lib/auth/guard";
import { adjustStock } from "@/server/stock";

export type AdjustStockState = { status: "idle" } | { status: "error"; message: string };

/**
 * Requested extension beyond the SDD: a role with canUpdate on SALES_STOCK
 * may directly correct a product's current quantity (e.g. after a physical
 * count), rather than only ever incrementing via a production load.
 */
export async function adjustStockAction(productId: string, newQuantity: string): Promise<AdjustStockState> {
  const user = await requireAction("SALES_STOCK", "UPDATE");

  const result = await adjustStock(user, { productId, newQuantity });
  if (result.status === "error") {
    return { status: "error", message: result.message };
  }

  revalidatePath("/stock");
  return { status: "idle" };
}
