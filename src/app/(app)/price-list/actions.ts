"use server";

import { revalidatePath } from "next/cache";
import { requireAction } from "@/lib/auth/guard";
import { updateProductPrice, updateProductName, deleteProduct } from "@/server/products";

export type UpdatePriceActionResult = { status: "ok" } | { status: "error"; message: string };

export async function updatePriceAction(
  productId: string,
  customerType: "WHOLESALE_B2B" | "RETAIL_B2C",
  rawPrice: string,
): Promise<UpdatePriceActionResult> {
  const user = await requireAction("PRICE_LIST", "UPDATE");

  const result = await updateProductPrice(user, productId, customerType, rawPrice);
  if (result.status === "error") {
    return { status: "error", message: result.message };
  }

  revalidatePath("/price-list");
  return { status: "ok" };
}

export type UpdateProductNameActionResult = { status: "ok" } | { status: "error"; message: string };

/** Requested extension beyond the SDD: a product's name may be edited after creation. */
export async function updateProductNameAction(
  productId: string,
  name: string,
): Promise<UpdateProductNameActionResult> {
  const user = await requireAction("PRICE_LIST", "UPDATE");

  const result = await updateProductName(user, productId, name);
  if (result.status === "error") {
    return { status: "error", message: result.message };
  }

  revalidatePath("/price-list");
  return { status: "ok" };
}

export type DeleteProductActionResult = { status: "ok" } | { status: "error"; message: string };

/** Requested extension beyond the SDD: a product never sold may be deleted. */
export async function deleteProductAction(productId: string): Promise<DeleteProductActionResult> {
  const user = await requireAction("PRICE_LIST", "DELETE");

  const result = await deleteProduct(user, productId);
  if (result.status === "error") {
    return { status: "error", message: result.message };
  }

  revalidatePath("/price-list");
  return { status: "ok" };
}
