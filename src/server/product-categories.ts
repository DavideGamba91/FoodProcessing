import "server-only";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import type { CurrentUser } from "@/lib/auth/guard";

export const createProductCategorySchema = z.object({
  name: z.string().trim().min(1, "Category name is required"),
});

export type CreateProductCategoryResult =
  | { status: "ok"; categoryId: string }
  | { status: "error"; message: string };

/** Only the Administrator (via PRICE_LIST write access) may add or deactivate a category. */
export async function createProductCategory(name: string): Promise<CreateProductCategoryResult> {
  const existing = await prisma.productCategory.findUnique({ where: { name } });
  if (existing) {
    if (existing.active) {
      return { status: "error", message: "A category with this name already exists" };
    }
    await prisma.productCategory.update({ where: { id: existing.id }, data: { active: true } });
    return { status: "ok", categoryId: existing.id };
  }

  const category = await prisma.productCategory.create({ data: { name } });
  return { status: "ok", categoryId: category.id };
}

export async function deactivateProductCategory(
  user: CurrentUser,
  categoryId: string,
): Promise<{ status: "ok" } | { status: "error"; message: string }> {
  const category = await prisma.productCategory.findUnique({ where: { id: categoryId } });
  if (!category) {
    return { status: "error", message: "Category not found" };
  }

  await prisma.$transaction(async (tx) => {
    await tx.productCategory.update({ where: { id: categoryId }, data: { active: false } });
    await writeAudit(tx, {
      userId: user.id,
      action: "PRODUCT_CATEGORY_MANAGEMENT",
      entityRef: `ProductCategory #${categoryId} (${category.name}) deactivated`,
    });
  });

  return { status: "ok" };
}

/** The Administrator may reactivate a deactivated category. */
export async function activateProductCategory(
  user: CurrentUser,
  categoryId: string,
): Promise<{ status: "ok" } | { status: "error"; message: string }> {
  const category = await prisma.productCategory.findUnique({ where: { id: categoryId } });
  if (!category) {
    return { status: "error", message: "Category not found" };
  }

  await prisma.$transaction(async (tx) => {
    await tx.productCategory.update({ where: { id: categoryId }, data: { active: true } });
    await writeAudit(tx, {
      userId: user.id,
      action: "PRODUCT_CATEGORY_MANAGEMENT",
      entityRef: `ProductCategory #${categoryId} (${category.name}) reactivated`,
    });
  });

  return { status: "ok" };
}

export type DeleteProductCategoryResult = { status: "ok" } | { status: "error"; message: string };

/**
 * The Administrator may permanently delete a category, but only once no
 * Product references it — Product.categoryId is a Restrict FK by design,
 * since a past product's category must remain resolvable forever, the same
 * historicisation guarantee deleteProduct() gives sales history. This
 * function checks that up front and returns a clear reason rather than
 * letting the FK constraint surface as a raw database error.
 */
export async function deleteProductCategory(
  user: CurrentUser,
  categoryId: string,
): Promise<DeleteProductCategoryResult> {
  const category = await prisma.productCategory.findUnique({ where: { id: categoryId } });
  if (!category) {
    return { status: "error", message: "Category not found" };
  }

  const productCount = await prisma.product.count({ where: { categoryId } });
  if (productCount > 0) {
    return {
      status: "error",
      message: `Cannot delete — ${productCount} product${productCount === 1 ? "" : "s"} reference this category.`,
    };
  }

  await prisma.$transaction(async (tx) => {
    await tx.productCategory.delete({ where: { id: categoryId } });
    await writeAudit(tx, {
      userId: user.id,
      action: "PRODUCT_CATEGORY_MANAGEMENT",
      entityRef: `ProductCategory #${categoryId} (${category.name}) deleted`,
    });
  });

  return { status: "ok" };
}
