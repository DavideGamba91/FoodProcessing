"use server";

import { revalidatePath } from "next/cache";
import { requireAction } from "@/lib/auth/guard";
import {
  updateProductPrice,
  updateProductMinQuantity,
  updateProductName,
  updateProductCategory,
  deleteProduct,
} from "@/server/products";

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

export type UpdateMinQuantityActionResult = { status: "ok" } | { status: "error"; message: string };

/** Requested extension beyond the SDD: a wholesale minimum order quantity, per product. */
export async function updateMinQuantityAction(
  productId: string,
  rawMinQuantity: string,
): Promise<UpdateMinQuantityActionResult> {
  const user = await requireAction("PRICE_LIST", "UPDATE");

  const result = await updateProductMinQuantity(user, productId, rawMinQuantity);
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

export type UpdateCategoryActionResult = { status: "ok" } | { status: "error"; message: string };

/** Requested extension: the Administrator may reassign a product's category after creation. */
export async function updateCategoryAction(
  productId: string,
  categoryId: string,
): Promise<UpdateCategoryActionResult> {
  const user = await requireAction("PRICE_LIST", "UPDATE");

  const result = await updateProductCategory(user, productId, categoryId);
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
