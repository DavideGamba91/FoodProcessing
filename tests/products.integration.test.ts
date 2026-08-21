/** Integration tests against the real database, mirroring tests/expenses.integration.test.ts. */
import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { prisma } from "@/lib/db";
import {
  updateProductName,
  deleteProduct,
  updateProductMinQuantity,
  updateProductCategory,
} from "@/server/products";
import { createSale } from "@/server/sales";
import type { CurrentUser } from "@/lib/auth/guard";

let testUser: CurrentUser;
let testCategoryId: string;
let otherCategoryId: string;
let inactiveCategoryId: string;
const createdProductIds: string[] = [];
const createdCustomerIds: string[] = [];
const createdSaleIds: string[] = [];

beforeAll(async () => {
  const user = await prisma.user.upsert({
    where: { username: "test-products-integration" },
    update: {},
    create: { username: "test-products-integration", passwordHash: "unused", role: "ADMINISTRATOR" },
  });
  testUser = { id: user.id, username: user.username, role: user.role };

  const category = await prisma.productCategory.upsert({
    where: { name: "Test Products Integration Category" },
    update: {},
    create: { name: "Test Products Integration Category" },
  });
  testCategoryId = category.id;

  const other = await prisma.productCategory.upsert({
    where: { name: "Test Products Integration Category (Other)" },
    update: { active: true },
    create: { name: "Test Products Integration Category (Other)" },
  });
  otherCategoryId = other.id;

  const inactive = await prisma.productCategory.upsert({
    where: { name: "Test Products Integration Category (Inactive)" },
    update: { active: false },
    create: { name: "Test Products Integration Category (Inactive)", active: false },
  });
  inactiveCategoryId = inactive.id;
});

afterEach(async () => {
  await prisma.saleLine.deleteMany({ where: { productId: { in: createdProductIds } } });
  await prisma.stockMovement.deleteMany({ where: { saleId: { in: createdSaleIds } } });
  await prisma.sale.deleteMany({ where: { id: { in: createdSaleIds } } });
  await prisma.customer.deleteMany({ where: { id: { in: createdCustomerIds } } });
  await prisma.stockMovement.deleteMany({ where: { productId: { in: createdProductIds } } });
  await prisma.stock.deleteMany({ where: { productId: { in: createdProductIds } } });
  await prisma.listPrice.deleteMany({ where: { productId: { in: createdProductIds } } });
  await prisma.product.deleteMany({ where: { id: { in: createdProductIds } } });
  await prisma.auditEntry.deleteMany({ where: { userId: testUser.id } });
  createdProductIds.length = 0;
  createdCustomerIds.length = 0;
  createdSaleIds.length = 0;
});

afterAll(async () => {
  await prisma.user.delete({ where: { id: testUser.id } });
  await prisma.productCategory.delete({ where: { id: testCategoryId } });
  await prisma.productCategory.delete({ where: { id: otherCategoryId } });
  await prisma.productCategory.delete({ where: { id: inactiveCategoryId } });
  await prisma.$disconnect();
});

describe("updateProductName — requested extension", () => {
  it("renames a product", async () => {
    const product = await prisma.product.create({ data: { name: `Old Name ${Date.now()}`, unit: "KG", categoryId: testCategoryId } });
    createdProductIds.push(product.id);

    const result = await updateProductName(testUser, product.id, `New Name ${Date.now()}`);
    expect(result.status).toBe("ok");

    const reloaded = await prisma.product.findUnique({ where: { id: product.id } });
    expect(reloaded!.name).not.toBe(product.name);
  });

  it("rejects an empty name", async () => {
    const product = await prisma.product.create({ data: { name: `Product ${Date.now()}`, unit: "KG", categoryId: testCategoryId } });
    createdProductIds.push(product.id);

    const result = await updateProductName(testUser, product.id, "   ");
    expect(result.status).toBe("error");
  });

  it("rejects a name that collides with another product", async () => {
    const other = await prisma.product.create({ data: { name: `Taken Name ${Date.now()}`, unit: "KG", categoryId: testCategoryId } });
    createdProductIds.push(other.id);
    const product = await prisma.product.create({ data: { name: `Product B ${Date.now()}`, unit: "KG", categoryId: testCategoryId } });
    createdProductIds.push(product.id);

    const result = await updateProductName(testUser, product.id, other.name);
    expect(result.status).toBe("error");

    const reloaded = await prisma.product.findUnique({ where: { id: product.id } });
    expect(reloaded!.name).not.toBe(other.name);
  });

  it("is a no-op success when the name is unchanged", async () => {
    const product = await prisma.product.create({ data: { name: `Unchanged ${Date.now()}`, unit: "KG", categoryId: testCategoryId } });
    createdProductIds.push(product.id);

    const result = await updateProductName(testUser, product.id, product.name);
    expect(result.status).toBe("ok");
  });

  it("writes exactly one audit entry per rename", async () => {
    const product = await prisma.product.create({ data: { name: `Audit Product ${Date.now()}`, unit: "KG", categoryId: testCategoryId } });
    createdProductIds.push(product.id);

    const before = await prisma.auditEntry.count({ where: { userId: testUser.id, action: "PRICE_CREATE_UPDATE" } });
    await updateProductName(testUser, product.id, `Renamed ${Date.now()}`);
    const after = await prisma.auditEntry.count({ where: { userId: testUser.id, action: "PRICE_CREATE_UPDATE" } });

    expect(after - before).toBe(1);
  });
});

describe("updateProductCategory — requested extension (admin reassigns a product's category)", () => {
  it("reassigns a product to a different active category", async () => {
    const product = await prisma.product.create({
      data: { name: `Recategorize ${Date.now()}`, unit: "KG", categoryId: testCategoryId },
    });
    createdProductIds.push(product.id);

    const result = await updateProductCategory(testUser, product.id, otherCategoryId);
    expect(result.status).toBe("ok");

    const reloaded = await prisma.product.findUnique({ where: { id: product.id } });
    expect(reloaded!.categoryId).toBe(otherCategoryId);
  });

  it("is a no-op success when the category is unchanged", async () => {
    const product = await prisma.product.create({
      data: { name: `Same Category ${Date.now()}`, unit: "KG", categoryId: testCategoryId },
    });
    createdProductIds.push(product.id);

    const result = await updateProductCategory(testUser, product.id, testCategoryId);
    expect(result.status).toBe("ok");
  });

  it("rejects an inactive category", async () => {
    const product = await prisma.product.create({
      data: { name: `Reject Inactive ${Date.now()}`, unit: "KG", categoryId: testCategoryId },
    });
    createdProductIds.push(product.id);

    const result = await updateProductCategory(testUser, product.id, inactiveCategoryId);
    expect(result.status).toBe("error");

    const reloaded = await prisma.product.findUnique({ where: { id: product.id } });
    expect(reloaded!.categoryId).toBe(testCategoryId);
  });

  it("rejects a nonexistent category", async () => {
    const product = await prisma.product.create({
      data: { name: `Reject Missing ${Date.now()}`, unit: "KG", categoryId: testCategoryId },
    });
    createdProductIds.push(product.id);

    const result = await updateProductCategory(testUser, product.id, "nonexistent-category-id");
    expect(result.status).toBe("error");
  });

  it("reports an error for a nonexistent product", async () => {
    const result = await updateProductCategory(testUser, "nonexistent-id", otherCategoryId);
    expect(result.status).toBe("error");
  });

  it("writes exactly one audit entry per reassignment", async () => {
    const product = await prisma.product.create({
      data: { name: `Audit Category ${Date.now()}`, unit: "KG", categoryId: testCategoryId },
    });
    createdProductIds.push(product.id);

    const before = await prisma.auditEntry.count({ where: { userId: testUser.id, action: "PRICE_CREATE_UPDATE" } });
    await updateProductCategory(testUser, product.id, otherCategoryId);
    const after = await prisma.auditEntry.count({ where: { userId: testUser.id, action: "PRICE_CREATE_UPDATE" } });

    expect(after - before).toBe(1);
  });
});

describe("updateProductMinQuantity — requested extension (wholesale minimum order quantity)", () => {
  it("requires a wholesale price to already be set", async () => {
    const product = await prisma.product.create({ data: { name: `No Price Yet ${Date.now()}`, unit: "KG", categoryId: testCategoryId } });
    createdProductIds.push(product.id);

    const result = await updateProductMinQuantity(testUser, product.id, "10");
    expect(result.status).toBe("error");

    expect(await prisma.listPrice.findFirst({ where: { productId: product.id } })).toBeNull();
  });

  it("sets a minimum quantity on the WHOLESALE_B2B row", async () => {
    const product = await prisma.product.create({ data: { name: `Min Qty ${Date.now()}`, unit: "KG", categoryId: testCategoryId } });
    createdProductIds.push(product.id);
    await prisma.listPrice.create({
      data: { productId: product.id, customerType: "WHOLESALE_B2B", price: "100.00", updatedById: testUser.id },
    });

    const result = await updateProductMinQuantity(testUser, product.id, "25");
    expect(result.status).toBe("ok");
    if (result.status === "ok") expect(result.minQuantityMilli).toBe(25000);

    const listPrice = await prisma.listPrice.findUnique({
      where: { productId_customerType: { productId: product.id, customerType: "WHOLESALE_B2B" } },
    });
    expect(Number(listPrice!.minQuantity)).toBe(25);
  });

  it("clears the minimum when given an empty value", async () => {
    const product = await prisma.product.create({ data: { name: `Clear Min Qty ${Date.now()}`, unit: "KG", categoryId: testCategoryId } });
    createdProductIds.push(product.id);
    await prisma.listPrice.create({
      data: {
        productId: product.id,
        customerType: "WHOLESALE_B2B",
        price: "100.00",
        minQuantity: "25.000",
        updatedById: testUser.id,
      },
    });

    const result = await updateProductMinQuantity(testUser, product.id, "");
    expect(result.status).toBe("ok");
    if (result.status === "ok") expect(result.minQuantityMilli).toBeNull();

    const listPrice = await prisma.listPrice.findUnique({
      where: { productId_customerType: { productId: product.id, customerType: "WHOLESALE_B2B" } },
    });
    expect(listPrice!.minQuantity).toBeNull();
  });

  it("is a no-op success clearing a minimum that was never set", async () => {
    const product = await prisma.product.create({ data: { name: `Never Set ${Date.now()}`, unit: "KG", categoryId: testCategoryId } });
    createdProductIds.push(product.id);

    const result = await updateProductMinQuantity(testUser, product.id, "");
    expect(result.status).toBe("ok");
  });

  it("rejects a fractional value for a PIECE product", async () => {
    const product = await prisma.product.create({ data: { name: `Pieces ${Date.now()}`, unit: "PIECE", categoryId: testCategoryId } });
    createdProductIds.push(product.id);
    await prisma.listPrice.create({
      data: { productId: product.id, customerType: "WHOLESALE_B2B", price: "50.00", updatedById: testUser.id },
    });

    const result = await updateProductMinQuantity(testUser, product.id, "2.5");
    expect(result.status).toBe("error");
  });

  it("reports an error for a nonexistent product", async () => {
    const result = await updateProductMinQuantity(testUser, "nonexistent-id", "10");
    expect(result.status).toBe("error");
  });

  it("writes exactly one audit entry per update", async () => {
    const product = await prisma.product.create({ data: { name: `Audit Min Qty ${Date.now()}`, unit: "KG", categoryId: testCategoryId } });
    createdProductIds.push(product.id);
    await prisma.listPrice.create({
      data: { productId: product.id, customerType: "WHOLESALE_B2B", price: "100.00", updatedById: testUser.id },
    });

    const before = await prisma.auditEntry.count({ where: { userId: testUser.id, action: "PRICE_CREATE_UPDATE" } });
    await updateProductMinQuantity(testUser, product.id, "10");
    const after = await prisma.auditEntry.count({ where: { userId: testUser.id, action: "PRICE_CREATE_UPDATE" } });

    expect(after - before).toBe(1);
  });
});

describe("deleteProduct — requested extension (only if never sold)", () => {
  it("deletes a product with no sales, along with its price/stock rows", async () => {
    const product = await prisma.product.create({ data: { name: `Deletable ${Date.now()}`, unit: "KG", categoryId: testCategoryId } });
    createdProductIds.push(product.id);
    await prisma.stock.create({ data: { productId: product.id, unit: "KG", currentQuantity: "10.000" } });
    await prisma.listPrice.create({
      data: { productId: product.id, customerType: "WHOLESALE_B2B", price: "100.00", updatedById: testUser.id },
    });
    await prisma.stockMovement.create({
      data: { productId: product.id, type: "PRODUCTION_LOAD", quantity: "10.000", userId: testUser.id },
    });

    const result = await deleteProduct(testUser, product.id);
    expect(result.status).toBe("ok");

    expect(await prisma.product.findUnique({ where: { id: product.id } })).toBeNull();
    expect(await prisma.stock.findUnique({ where: { productId: product.id } })).toBeNull();
    expect(await prisma.listPrice.findMany({ where: { productId: product.id } })).toHaveLength(0);
    expect(await prisma.stockMovement.findMany({ where: { productId: product.id } })).toHaveLength(0);
  });

  it("blocks deletion of a product with any sales history", async () => {
    const product = await prisma.product.create({ data: { name: `Sold Product ${Date.now()}`, unit: "KG", categoryId: testCategoryId } });
    createdProductIds.push(product.id);
    await prisma.stock.create({ data: { productId: product.id, unit: "KG", currentQuantity: "10.000" } });
    await prisma.listPrice.create({
      data: { productId: product.id, customerType: "RETAIL_B2C", price: "100.00", updatedById: testUser.id },
    });

    const customer = await prisma.customer.create({
      data: {
        name: `Test Customer ${Date.now()}`,
        address: "1 Test St",
        contactName: "Test",
        contactEmail: "test@example.com",
        contactPhone: "123",
      },
    });
    createdCustomerIds.push(customer.id);

    const saleResult = await createSale(testUser, {
      customerType: "RETAIL_B2C",
      saleDate: "2026-06-01",
      lines: [{ productId: product.id, quantity: "1.000", lineDiscountType: "PERCENTAGE", lineDiscountValue: "0" }],
      totalDiscountType: "PERCENTAGE",
      totalDiscountValue: "0",
    });
    expect(saleResult.status).toBe("ok");
    if (saleResult.status === "ok") createdSaleIds.push(saleResult.saleId);

    const result = await deleteProduct(testUser, product.id);
    expect(result.status).toBe("error");

    // The product must still exist — the blocked delete did nothing.
    expect(await prisma.product.findUnique({ where: { id: product.id } })).not.toBeNull();
  });

  it("reports an error for a nonexistent product", async () => {
    const result = await deleteProduct(testUser, "nonexistent-id");
    expect(result.status).toBe("error");
  });

  it("writes exactly one audit entry per deletion", async () => {
    const product = await prisma.product.create({ data: { name: `Audit Delete ${Date.now()}`, unit: "PIECE", categoryId: testCategoryId } });
    createdProductIds.push(product.id);

    const before = await prisma.auditEntry.count({ where: { userId: testUser.id, action: "PRICE_CREATE_UPDATE" } });
    await deleteProduct(testUser, product.id);
    const after = await prisma.auditEntry.count({ where: { userId: testUser.id, action: "PRICE_CREATE_UPDATE" } });

    expect(after - before).toBe(1);
    // Prevent afterEach from trying to delete an already-gone product.
    createdProductIds.splice(createdProductIds.indexOf(product.id), 1);
  });
});
