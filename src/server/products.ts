import "server-only";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { parseMoneyInput } from "@/lib/format/money";
import { validateNonNegativeQuantity } from "@/lib/validation/quantity";
import type { CurrentUser } from "@/lib/auth/guard";

/**
 * Shared between the PUT /api/products/[id]/prices route handler (the
 * documented SDD contract) and the price-list page's inline-edit server
 * action, so there is exactly one implementation of the write path — not
 * two copies that could drift.
 */

export const updatePriceSchema = z.object({
  customerType: z.enum(["WHOLESALE_B2B", "RETAIL_B2C"]),
  price: z.string().refine((v) => parseMoneyInput(v) !== null, {
    message: "Price must be a positive number with at most 2 decimal places",
  }),
});

export type UpdatePriceResult =
  | { status: "ok"; priceMinor: number }
  | { status: "error"; message: string };

export const createProductSchema = z.object({
  name: z.string().trim().min(1, "Product name is required"),
  unit: z.enum(["KG", "PIECE"]),
  categoryId: z.string().min(1, "Category is required"),
});

export type CreateProductInput = z.infer<typeof createProductSchema>;

export type CreateProductResult =
  | { status: "ok"; productId: string }
  | { status: "error"; message: string; field?: "name" | "categoryId" };

/** RF-01: only CEO or Administrator may add a product to the price list. */
export async function createProduct(
  user: CurrentUser,
  input: CreateProductInput,
): Promise<CreateProductResult> {
  const existing = await prisma.product.findUnique({ where: { name: input.name } });
  if (existing) {
    return { status: "error", message: "A product with this name already exists", field: "name" };
  }

  const category = await prisma.productCategory.findUnique({ where: { id: input.categoryId } });
  if (!category || !category.active) {
    return { status: "error", message: "Selected category was not found", field: "categoryId" };
  }

  const product = await prisma.$transaction(async (tx) => {
    const created = await tx.product.create({
      data: { name: input.name, unit: input.unit, categoryId: input.categoryId },
    });
    await tx.stock.create({ data: { productId: created.id, unit: input.unit, currentQuantity: 0 } });
    await writeAudit(tx, {
      userId: user.id,
      action: "PRICE_CREATE_UPDATE",
      entityRef: `Product #${created.id} (${created.name})`,
    });
    return created;
  });

  return { status: "ok", productId: product.id };
}

export type UpdateProductNameResult =
  | { status: "ok" }
  | { status: "error"; message: string; field?: "name" };

/**
 * Requested extension beyond the SDD: a product's name may be edited after
 * creation (the SDD only ever describes creating a product with a fixed
 * name — RF-01's data model has no rename operation). Unit is deliberately
 * not editable here: RF-08/RF-18 depend on it being fixed at creation and
 * every sale line / stock movement already recorded against this product
 * assumes it never changes.
 */
export async function updateProductName(
  user: CurrentUser,
  productId: string,
  name: string,
): Promise<UpdateProductNameResult> {
  const trimmed = name.trim();
  if (!trimmed) {
    return { status: "error", message: "Product name is required", field: "name" };
  }

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || !product.active) {
    return { status: "error", message: "Product not found" };
  }

  if (trimmed === product.name) {
    return { status: "ok" };
  }

  const clash = await prisma.product.findUnique({ where: { name: trimmed } });
  if (clash) {
    return { status: "error", message: "A product with this name already exists", field: "name" };
  }

  await prisma.$transaction(async (tx) => {
    await tx.product.update({ where: { id: productId }, data: { name: trimmed } });
    await writeAudit(tx, {
      userId: user.id,
      action: "PRICE_CREATE_UPDATE",
      entityRef: `Product #${productId} renamed "${product.name}" -> "${trimmed}"`,
    });
  });

  return { status: "ok" };
}

export type UpdateProductCategoryResult =
  | { status: "ok" }
  | { status: "error"; message: string };

/**
 * Requested extension: a product's category may be reassigned after
 * creation, unlike unit (see the comment on updateProductName above) — a
 * category is an organizational label, not a value baked into recorded
 * sale/stock quantities, so changing it has no effect on history.
 */
export async function updateProductCategory(
  user: CurrentUser,
  productId: string,
  categoryId: string,
): Promise<UpdateProductCategoryResult> {
  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || !product.active) {
    return { status: "error", message: "Product not found" };
  }

  const category = await prisma.productCategory.findUnique({ where: { id: categoryId } });
  if (!category || !category.active) {
    return { status: "error", message: "Selected category was not found" };
  }

  if (categoryId === product.categoryId) {
    return { status: "ok" };
  }

  await prisma.$transaction(async (tx) => {
    await tx.product.update({ where: { id: productId }, data: { categoryId } });
    await writeAudit(tx, {
      userId: user.id,
      action: "PRICE_CREATE_UPDATE",
      entityRef: `Product #${productId} (${product.name}) category changed`,
    });
  });

  return { status: "ok" };
}

export type DeleteProductResult = { status: "ok" } | { status: "error"; message: string };

/**
 * Requested extension beyond the SDD: a product that has never been sold
 * may be deleted outright. "Never sold" means zero SaleLine rows —
 * ListPrice/Stock/StockMovement (load-only, since there is no sale to have
 * unloaded stock) are deleted along with it in the same transaction, since
 * nothing sale-related exists to protect once that condition holds. A
 * product with any sales history is blocked, same reasoning as
 * deleteCustomer(): a past sale's product reference must remain resolvable
 * forever (RF-03's historicisation).
 */
export async function deleteProduct(user: CurrentUser, productId: string): Promise<DeleteProductResult> {
  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product) {
    return { status: "error", message: "Product not found" };
  }

  const saleLineCount = await prisma.saleLine.count({ where: { productId } });
  if (saleLineCount > 0) {
    return {
      status: "error",
      message: `Cannot delete — ${saleLineCount} sale line${saleLineCount === 1 ? "" : "s"} reference this product.`,
    };
  }

  await prisma.$transaction(async (tx) => {
    await tx.stockMovement.deleteMany({ where: { productId } });
    await tx.stock.deleteMany({ where: { productId } });
    await tx.listPrice.deleteMany({ where: { productId } });
    await tx.product.delete({ where: { id: productId } });
    await writeAudit(tx, {
      userId: user.id,
      action: "PRICE_CREATE_UPDATE",
      entityRef: `Product #${productId} (${product.name}) deleted`,
    });
  });

  return { status: "ok" };
}

export type UpdateMinQuantityResult =
  | { status: "ok"; minQuantityMilli: number | null }
  | { status: "error"; message: string };

/**
 * Requested extension beyond the SDD: a wholesale/B2B minimum order
 * quantity, set per product on the same ListPrice row as its wholesale
 * price. An empty string clears the minimum (stored as null — "no minimum",
 * not zero); any other value must be a valid non-negative quantity for the
 * product's unit (RF-08's integer-for-PIECE / up-to-3-decimals-for-KG rule
 * applies here too, since it is compared directly against a sale line's
 * quantity). Retail has no minimum concept, so this always writes the
 * WHOLESALE_B2B row.
 *
 * Requires a wholesale price to already be set: unlike updateProductPrice(),
 * this never creates the ListPrice row itself — doing so would need a
 * placeholder price value, and a fabricated price is a worse bug than
 * asking the admin to set the real one first via the price cell next to it.
 */
export async function updateProductMinQuantity(
  user: CurrentUser,
  productId: string,
  rawMinQuantity: string,
): Promise<UpdateMinQuantityResult> {
  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || !product.active) {
    return { status: "error", message: "Product not found" };
  }

  const existing = await prisma.listPrice.findUnique({
    where: { productId_customerType: { productId, customerType: "WHOLESALE_B2B" } },
  });

  const trimmed = rawMinQuantity.trim();
  if (trimmed === "") {
    // Nothing to clear on a row that doesn't exist yet.
    if (!existing) {
      return { status: "ok", minQuantityMilli: null };
    }
    await prisma.$transaction(async (tx) => {
      await tx.listPrice.update({
        where: { id: existing.id },
        data: { minQuantity: null, updatedById: user.id },
      });
      await writeAudit(tx, {
        userId: user.id,
        action: "PRICE_CREATE_UPDATE",
        entityRef: `Product #${productId} (WHOLESALE_B2B minimum quantity cleared)`,
      });
    });
    return { status: "ok", minQuantityMilli: null };
  }

  if (!existing) {
    return { status: "error", message: "Set a wholesale price for this product before setting a minimum quantity" };
  }

  const result = validateNonNegativeQuantity(trimmed, product.unit);
  if (!result.valid) {
    return { status: "error", message: "Enter a valid minimum quantity for this product's unit" };
  }

  const minQuantityMilli = result.milliUnits!;
  const minQuantityMajor = (minQuantityMilli / 1000).toFixed(3);

  await prisma.$transaction(async (tx) => {
    await tx.listPrice.update({
      where: { id: existing.id },
      data: { minQuantity: minQuantityMajor, updatedById: user.id },
    });
    await writeAudit(tx, {
      userId: user.id,
      action: "PRICE_CREATE_UPDATE",
      entityRef: `Product #${productId} (WHOLESALE_B2B minimum quantity)`,
    });
  });

  return { status: "ok", minQuantityMilli };
}

export async function updateProductPrice(
  user: CurrentUser,
  productId: string,
  customerType: "WHOLESALE_B2B" | "RETAIL_B2C",
  rawPrice: string,
): Promise<UpdatePriceResult> {
  const parsed = updatePriceSchema.shape.price.safeParse(rawPrice);
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Invalid price" };
  }

  const priceMinor = parseMoneyInput(rawPrice)!;
  if (priceMinor <= 0) {
    return { status: "error", message: "Price must be greater than zero" };
  }

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || !product.active) {
    return { status: "error", message: "Product not found" };
  }

  const priceMajor = (priceMinor / 100).toFixed(2);

  await prisma.$transaction(async (tx) => {
    await tx.listPrice.upsert({
      where: { productId_customerType: { productId, customerType } },
      update: { price: priceMajor, updatedById: user.id },
      create: { productId, customerType, price: priceMajor, updatedById: user.id },
    });
    await writeAudit(tx, {
      userId: user.id,
      action: "PRICE_CREATE_UPDATE",
      entityRef: `Product #${productId} (${customerType})`,
    });
  });

  return { status: "ok", priceMinor };
}
