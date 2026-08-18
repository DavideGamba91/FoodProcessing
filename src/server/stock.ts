import "server-only";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { validateQuantity, validateNonNegativeQuantity } from "@/lib/validation/quantity";
import type { CurrentUser } from "@/lib/auth/guard";

export const stockLoadSchema = z.object({
  productId: z.string().trim().min(1, "Product is required"),
  quantity: z.string().trim().min(1, "Quantity is required"),
  unit: z.enum(["KG", "PIECE"]),
});

export type StockLoadInput = z.infer<typeof stockLoadSchema>;

export type CreateStockLoadResult =
  | { status: "ok" }
  | { status: "error"; message: string; field?: "productId" | "quantity" | "unit" };

/**
 * RF-16/RF-17/RF-18: a production load always increases stock; the load's
 * unit must match the product's fixed unit exactly (no conversion is ever
 * attempted — a mismatch is rejected outright), and the quantity follows
 * the same integer/3-decimal rule as a sale line (RF-08).
 */
export async function createStockLoad(
  user: CurrentUser,
  input: StockLoadInput,
): Promise<CreateStockLoadResult> {
  const product = await prisma.product.findUnique({ where: { id: input.productId } });
  if (!product || !product.active) {
    return { status: "error", message: "Product not found", field: "productId" };
  }

  if (input.unit !== product.unit) {
    return {
      status: "error",
      message: `This product is measured in ${product.unit === "KG" ? "kg" : "pieces"}, not ${input.unit === "KG" ? "kg" : "pieces"}`,
      field: "unit",
    };
  }

  const quantityResult = validateQuantity(input.quantity, product.unit);
  if (!quantityResult.valid) {
    return {
      status: "error",
      message:
        quantityResult.error === "PIECE_MUST_BE_INTEGER"
          ? "This product is sold by the piece — enter a whole number"
          : quantityResult.error === "KG_TOO_MANY_DECIMALS"
            ? "This product is sold by weight — enter up to 3 decimal places"
            : "Enter a valid quantity greater than zero",
      field: "quantity",
    };
  }

  const quantityDecimal = (quantityResult.milliUnits! / 1000).toFixed(3);

  await prisma.$transaction(async (tx) => {
    await tx.stock.upsert({
      where: { productId: product.id },
      update: { currentQuantity: { increment: quantityDecimal }, unit: product.unit },
      create: { productId: product.id, currentQuantity: quantityDecimal, unit: product.unit },
    });
    await tx.stockMovement.create({
      data: {
        productId: product.id,
        type: "PRODUCTION_LOAD",
        quantity: quantityDecimal,
        userId: user.id,
      },
    });
    await writeAudit(tx, {
      userId: user.id,
      action: "STOCK_LOAD",
      entityRef: `Product #${product.id} (${product.name})`,
    });
  });

  return { status: "ok" };
}

export const stockAdjustSchema = z.object({
  productId: z.string().trim().min(1, "Product is required"),
  newQuantity: z.string().trim().min(1, "Quantity is required"),
});

export type StockAdjustInput = z.infer<typeof stockAdjustSchema>;

export type AdjustStockResult =
  | { status: "ok" }
  | { status: "error"; message: string; field?: "productId" | "newQuantity" };

/**
 * Requested extension beyond the SDD: an authorized role can directly
 * correct a product's current stock quantity (e.g. after a physical count
 * finds a discrepancy), rather than only ever incrementing via a
 * production load. This sets the *absolute* new quantity; the signed delta
 * (new - old) is recorded as one MANUAL_ADJUSTMENT StockMovement — see the
 * schema comment on StockMovement.quantity for why this movement type
 * carries a signed value instead of the always-positive convention the
 * other movement types use.
 *
 * A zero-quantity result (setting stock to exactly 0) is allowed, same as
 * RF-11's edge case for a sale that exhausts stock exactly. A negative
 * target quantity is rejected — stock can never go below zero.
 */
export async function adjustStock(user: CurrentUser, input: StockAdjustInput): Promise<AdjustStockResult> {
  const product = await prisma.product.findUnique({ where: { id: input.productId }, include: { stock: true } });
  if (!product || !product.active) {
    return { status: "error", message: "Product not found", field: "productId" };
  }

  const quantityResult = validateNonNegativeQuantity(input.newQuantity, product.unit);
  if (!quantityResult.valid) {
    return {
      status: "error",
      message:
        quantityResult.error === "PIECE_MUST_BE_INTEGER"
          ? "This product is sold by the piece — enter a whole number"
          : quantityResult.error === "KG_TOO_MANY_DECIMALS"
            ? "This product is sold by weight — enter up to 3 decimal places"
            : "Enter a valid quantity",
      field: "newQuantity",
    };
  }
  const newMilli = quantityResult.milliUnits!;

  const currentMilli = product.stock ? Math.round(Number(product.stock.currentQuantity) * 1000) : 0;
  const deltaMilli = newMilli - currentMilli;

  if (deltaMilli === 0) {
    return { status: "error", message: "New quantity is the same as the current quantity", field: "newQuantity" };
  }

  const newQuantityDecimal = (newMilli / 1000).toFixed(3);
  const deltaDecimal = (deltaMilli / 1000).toFixed(3);

  await prisma.$transaction(async (tx) => {
    await tx.stock.upsert({
      where: { productId: product.id },
      update: { currentQuantity: newQuantityDecimal, unit: product.unit },
      create: { productId: product.id, currentQuantity: newQuantityDecimal, unit: product.unit },
    });
    await tx.stockMovement.create({
      data: {
        productId: product.id,
        type: "MANUAL_ADJUSTMENT",
        quantity: deltaDecimal, // signed — see the StockMovement schema comment.
        userId: user.id,
      },
    });
    await writeAudit(tx, {
      userId: user.id,
      action: "STOCK_ADJUSTMENT",
      entityRef: `Product #${product.id} (${product.name}): ${(currentMilli / 1000).toFixed(3)} -> ${(newMilli / 1000).toFixed(3)}`,
    });
  });

  return { status: "ok" };
}
