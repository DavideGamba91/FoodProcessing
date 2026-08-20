/**
 * Integration tests against the real database (docker compose's postgres).
 * These exercise createSale() directly rather than through HTTP, so they
 * cover the same RF criteria as a live end-to-end check but run in CI.
 *
 * Each test creates its own product/customer/user fixtures and cleans up
 * afterward, so the suite does not depend on or corrupt the dev seed data.
 */
import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { prisma } from "@/lib/db";
import { createSale, updateSale, deleteSale, InsufficientStockError } from "@/server/sales";
import type { CurrentUser } from "@/lib/auth/guard";

let testUser: CurrentUser;
let testCategoryId: string;
const createdProductIds: string[] = [];
const createdCustomerIds: string[] = [];

async function makeProduct(opts: {
  name: string;
  unit: "KG" | "PIECE";
  wholesalePrice?: string;
  wholesaleMinQty?: string;
  retailPrice?: string;
  stock: string;
}) {
  const product = await prisma.product.create({
    data: { name: opts.name, unit: opts.unit, categoryId: testCategoryId },
  });
  createdProductIds.push(product.id);

  if (opts.wholesalePrice) {
    await prisma.listPrice.create({
      data: {
        productId: product.id,
        customerType: "WHOLESALE_B2B",
        price: opts.wholesalePrice,
        minQuantity: opts.wholesaleMinQty ?? null,
        updatedById: testUser.id,
      },
    });
  }
  if (opts.retailPrice) {
    await prisma.listPrice.create({
      data: {
        productId: product.id,
        customerType: "RETAIL_B2C",
        price: opts.retailPrice,
        updatedById: testUser.id,
      },
    });
  }
  await prisma.stock.create({ data: { productId: product.id, unit: opts.unit, currentQuantity: opts.stock } });
  return product;
}

async function makeCustomer() {
  const customer = await prisma.customer.create({
    data: {
      name: `Test Customer ${Date.now()}-${Math.random()}`,
      address: "1 Test Street",
      contactName: "Test Contact",
      contactEmail: "test@example.com",
      contactPhone: "123456",
    },
  });
  createdCustomerIds.push(customer.id);
  return customer;
}

beforeAll(async () => {
  const user = await prisma.user.upsert({
    where: { username: "test-sales-integration" },
    update: {},
    create: { username: "test-sales-integration", passwordHash: "unused", role: "PRODUCTION_MANAGER" },
  });
  testUser = { id: user.id, username: user.username, role: user.role };

  const category = await prisma.productCategory.upsert({
    where: { name: "Test Sales Integration Category" },
    update: {},
    create: { name: "Test Sales Integration Category" },
  });
  testCategoryId = category.id;
});

afterEach(async () => {
  // Sale/SaleLine/StockMovement all restrict-FK back to Product and
  // Customer, so every row referencing a test fixture must be gone before
  // the fixture itself can be deleted. Capture the affected sale IDs before
  // deleting anything, since deleting SaleLine first would make them
  // unfindable via the product/customer relation.
  const affectedSales = await prisma.sale.findMany({
    where: {
      OR: [
        { customerId: { in: createdCustomerIds } },
        { lines: { some: { productId: { in: createdProductIds } } } },
      ],
    },
    select: { id: true },
  });
  const saleIds = affectedSales.map((s) => s.id);

  await prisma.saleLine.deleteMany({ where: { saleId: { in: saleIds } } });
  await prisma.stockMovement.deleteMany({ where: { saleId: { in: saleIds } } });
  await prisma.sale.deleteMany({ where: { id: { in: saleIds } } });
  await prisma.stockMovement.deleteMany({ where: { productId: { in: createdProductIds } } });
  await prisma.listPrice.deleteMany({ where: { productId: { in: createdProductIds } } });
  await prisma.stock.deleteMany({ where: { productId: { in: createdProductIds } } });
  await prisma.product.deleteMany({ where: { id: { in: createdProductIds } } });
  await prisma.customer.deleteMany({ where: { id: { in: createdCustomerIds } } });
  createdProductIds.length = 0;
  createdCustomerIds.length = 0;
});

afterAll(async () => {
  await prisma.auditEntry.deleteMany({ where: { userId: testUser.id } });
  // Guard against a leftover sale if a test above threw before its own
  // afterEach ran — SaleLine restrict-FKs to Sale, so it must go first.
  const leftoverSaleIds = (await prisma.sale.findMany({ where: { userId: testUser.id }, select: { id: true } })).map(
    (s) => s.id,
  );
  await prisma.saleLine.deleteMany({ where: { saleId: { in: leftoverSaleIds } } });
  await prisma.stockMovement.deleteMany({ where: { userId: testUser.id } });
  await prisma.sale.deleteMany({ where: { id: { in: leftoverSaleIds } } });
  await prisma.user.delete({ where: { id: testUser.id } });
  await prisma.productCategory.delete({ where: { id: testCategoryId } });
  await prisma.$disconnect();
});

describe("createSale — RF-11 (stock verification)", () => {
  it("accepts a quantity exactly equal to available stock, leaving stock at 0", async () => {
    const product = await makeProduct({ name: "Edge Case Cheese", unit: "KG", wholesalePrice: "1000.00", stock: "10.000" });
    const customer = await makeCustomer();

    const result = await createSale(testUser, {
      customerType: "WHOLESALE_B2B",
      customerId: customer.id,
      invoiceNumber: "INV-TEST",
      saleDate: "2026-06-01",
      lines: [{ productId: product.id, quantity: "10.000", lineDiscountType: "PERCENTAGE", lineDiscountValue: "0" }],
      totalDiscountType: "PERCENTAGE",
      totalDiscountValue: "0",
    });

    expect(result.status).toBe("ok");
    const stock = await prisma.stock.findUnique({ where: { productId: product.id } });
    expect(Number(stock!.currentQuantity)).toBe(0);
  });

  it("rejects a quantity one unit above available stock, leaving stock unchanged", async () => {
    const product = await makeProduct({ name: "Overdraft Cheese", unit: "KG", wholesalePrice: "1000.00", stock: "10.000" });
    const customer = await makeCustomer();

    await expect(
      createSale(testUser, {
        customerType: "WHOLESALE_B2B",
        customerId: customer.id,
        invoiceNumber: "INV-TEST",
        saleDate: "2026-06-01",
        lines: [{ productId: product.id, quantity: "10.001", lineDiscountType: "PERCENTAGE", lineDiscountValue: "0" }],
        totalDiscountType: "PERCENTAGE",
        totalDiscountValue: "0",
      }),
    ).rejects.toBeInstanceOf(InsufficientStockError);

    const stock = await prisma.stock.findUnique({ where: { productId: product.id } });
    expect(Number(stock!.currentQuantity)).toBe(10);
  });

  it("does not persist a sale when stock verification fails (RF-25, no partial save)", async () => {
    const product = await makeProduct({ name: "No Partial Cheese", unit: "KG", wholesalePrice: "1000.00", stock: "5.000" });
    const customer = await makeCustomer();

    await createSale(testUser, {
      customerType: "WHOLESALE_B2B",
      customerId: customer.id,
      invoiceNumber: "INV-TEST",
      saleDate: "2026-06-01",
      lines: [{ productId: product.id, quantity: "100.000", lineDiscountType: "PERCENTAGE", lineDiscountValue: "0" }],
      totalDiscountType: "PERCENTAGE",
      totalDiscountValue: "0",
    }).catch(() => {});

    const salesForProduct = await prisma.sale.findMany({ where: { lines: { some: { productId: product.id } } } });
    expect(salesForProduct).toHaveLength(0);
  });
});

describe("createSale — RF-16 (stock decrement equality)", () => {
  it("decrements stock by exactly the quantity sold", async () => {
    const product = await makeProduct({ name: "Decrement Cheese", unit: "KG", wholesalePrice: "1000.00", stock: "40.500" });
    const customer = await makeCustomer();

    await createSale(testUser, {
      customerType: "WHOLESALE_B2B",
      customerId: customer.id,
      invoiceNumber: "INV-TEST",
      saleDate: "2026-06-01",
      lines: [{ productId: product.id, quantity: "12.250", lineDiscountType: "PERCENTAGE", lineDiscountValue: "0" }],
      totalDiscountType: "PERCENTAGE",
      totalDiscountValue: "0",
    });

    const stock = await prisma.stock.findUnique({ where: { productId: product.id } });
    expect(Number(stock!.currentQuantity)).toBeCloseTo(28.25, 3);
  });
});

describe("createSale — RF-03 (price historicisation)", () => {
  it("keeps the sale line's price unchanged after the list price is later updated", async () => {
    const product = await makeProduct({ name: "Historicised Cheese", unit: "KG", wholesalePrice: "5000.00", stock: "20.000" });
    const customer = await makeCustomer();

    const result = await createSale(testUser, {
      customerType: "WHOLESALE_B2B",
      customerId: customer.id,
      invoiceNumber: "INV-TEST",
      saleDate: "2026-06-01",
      lines: [{ productId: product.id, quantity: "1.000", lineDiscountType: "PERCENTAGE", lineDiscountValue: "0" }],
      totalDiscountType: "PERCENTAGE",
      totalDiscountValue: "0",
    });
    expect(result.status).toBe("ok");
    const saleId = (result as { status: "ok"; saleId: string }).saleId;

    await prisma.listPrice.updateMany({
      where: { productId: product.id, customerType: "WHOLESALE_B2B" },
      data: { price: "9999.00" },
    });

    const line = await prisma.saleLine.findFirst({ where: { saleId } });
    expect(Number(line!.unitPriceApplied)).toBe(5000);
  });
});

describe("createSale — RF-04/RF-09/RF-12 (validation, all errors at once)", () => {
  it("rejects zero lines", async () => {
    const result = await createSale(testUser, {
      customerType: "RETAIL_B2C",
      saleDate: "2026-06-01",
      lines: [],
      totalDiscountType: "PERCENTAGE",
      totalDiscountValue: "0",
    });
    expect(result.status).toBe("error");
  });

  it("rejects a wholesale sale with no customer selected", async () => {
    const product = await makeProduct({ name: "No Customer Cheese", unit: "KG", wholesalePrice: "1000.00", stock: "10.000" });
    const result = await createSale(testUser, {
      customerType: "WHOLESALE_B2B",
      saleDate: "2026-06-01",
      lines: [{ productId: product.id, quantity: "1.000", lineDiscountType: "PERCENTAGE", lineDiscountValue: "0" }],
      totalDiscountType: "PERCENTAGE",
      totalDiscountValue: "0",
    });
    expect(result.status).toBe("error");
    if (result.status === "error") {
      expect(result.fieldErrors.customerId).toBeDefined();
    }
  });

  it("reports multiple independent errors in a single response, not just the first", async () => {
    const product = await makeProduct({ name: "Multi Error Cheese", unit: "KG", wholesalePrice: "1000.00", stock: "10.000" });
    const result = await createSale(testUser, {
      customerType: "WHOLESALE_B2B",
      // customerId missing (error 1) AND an invalid date (error 2) AND a
      // bad quantity (error 3) — all three must appear together.
      saleDate: "2026-02-31",
      lines: [{ productId: product.id, quantity: "abc", lineDiscountType: "PERCENTAGE", lineDiscountValue: "0" }],
      totalDiscountType: "PERCENTAGE",
      totalDiscountValue: "0",
    });
    expect(result.status).toBe("error");
    if (result.status === "error") {
      expect(result.fieldErrors.customerId).toBeDefined();
      expect(result.fieldErrors.saleDate).toBeDefined();
      expect(result.fieldErrors["lines.0.quantity"]).toBeDefined();
    }
  });

  it("rejects a sale with no list price for the selected customer type", async () => {
    const product = await makeProduct({ name: "Retail Only Cheese", unit: "KG", retailPrice: "1000.00", stock: "10.000" });
    const customer = await makeCustomer();
    const result = await createSale(testUser, {
      customerType: "WHOLESALE_B2B",
      customerId: customer.id,
      invoiceNumber: "INV-TEST",
      saleDate: "2026-06-01",
      lines: [{ productId: product.id, quantity: "1.000", lineDiscountType: "PERCENTAGE", lineDiscountValue: "0" }],
      totalDiscountType: "PERCENTAGE",
      totalDiscountValue: "0",
    });
    expect(result.status).toBe("error");
    if (result.status === "error") {
      expect(result.fieldErrors["lines.0.productId"]).toBeDefined();
    }
  });
});

describe("createSale — requested extension: wholesale minimum order quantity", () => {
  it("rejects a wholesale line below the product's minimum", async () => {
    const product = await makeProduct({
      name: "MOQ Cheese",
      unit: "KG",
      wholesalePrice: "1000.00",
      wholesaleMinQty: "25.000",
      stock: "100.000",
    });
    const customer = await makeCustomer();
    const result = await createSale(testUser, {
      customerType: "WHOLESALE_B2B",
      customerId: customer.id,
      invoiceNumber: "INV-TEST",
      saleDate: "2026-06-01",
      lines: [{ productId: product.id, quantity: "5.000", lineDiscountType: "PERCENTAGE", lineDiscountValue: "0" }],
      totalDiscountType: "PERCENTAGE",
      totalDiscountValue: "0",
    });
    expect(result.status).toBe("error");
    if (result.status === "error") {
      expect(result.fieldErrors["lines.0.quantity"]).toBeDefined();
    }
  });

  it("accepts a wholesale line at exactly the minimum", async () => {
    const product = await makeProduct({
      name: "MOQ Exact Cheese",
      unit: "KG",
      wholesalePrice: "1000.00",
      wholesaleMinQty: "25.000",
      stock: "100.000",
    });
    const customer = await makeCustomer();
    const result = await createSale(testUser, {
      customerType: "WHOLESALE_B2B",
      customerId: customer.id,
      invoiceNumber: "INV-TEST",
      saleDate: "2026-06-01",
      lines: [{ productId: product.id, quantity: "25.000", lineDiscountType: "PERCENTAGE", lineDiscountValue: "0" }],
      totalDiscountType: "PERCENTAGE",
      totalDiscountValue: "0",
    });
    expect(result.status).toBe("ok");
  });

  it("does not enforce the minimum on a retail sale of the same product", async () => {
    const product = await makeProduct({
      name: "MOQ Retail Cheese",
      unit: "KG",
      wholesalePrice: "1000.00",
      wholesaleMinQty: "25.000",
      retailPrice: "1200.00",
      stock: "100.000",
    });
    const result = await createSale(testUser, {
      customerType: "RETAIL_B2C",
      saleDate: "2026-06-01",
      lines: [{ productId: product.id, quantity: "1.000", lineDiscountType: "PERCENTAGE", lineDiscountValue: "0" }],
      totalDiscountType: "PERCENTAGE",
      totalDiscountValue: "0",
    });
    expect(result.status).toBe("ok");
  });

  it("has no effect when the product has no minimum set", async () => {
    const product = await makeProduct({
      name: "No MOQ Cheese",
      unit: "KG",
      wholesalePrice: "1000.00",
      stock: "100.000",
    });
    const customer = await makeCustomer();
    const result = await createSale(testUser, {
      customerType: "WHOLESALE_B2B",
      customerId: customer.id,
      invoiceNumber: "INV-TEST",
      saleDate: "2026-06-01",
      lines: [{ productId: product.id, quantity: "0.100", lineDiscountType: "PERCENTAGE", lineDiscountValue: "0" }],
      totalDiscountType: "PERCENTAGE",
      totalDiscountValue: "0",
    });
    expect(result.status).toBe("ok");
  });

  it("re-enforces the minimum on updateSale, the same as create", async () => {
    const product = await makeProduct({
      name: "MOQ Edit Cheese",
      unit: "KG",
      wholesalePrice: "1000.00",
      wholesaleMinQty: "25.000",
      stock: "100.000",
    });
    const customer = await makeCustomer();
    const created = await createSale(testUser, {
      customerType: "WHOLESALE_B2B",
      customerId: customer.id,
      invoiceNumber: "INV-TEST",
      saleDate: "2026-06-01",
      lines: [{ productId: product.id, quantity: "25.000", lineDiscountType: "PERCENTAGE", lineDiscountValue: "0" }],
      totalDiscountType: "PERCENTAGE",
      totalDiscountValue: "0",
    });
    expect(created.status).toBe("ok");
    if (created.status !== "ok") return;

    const result = await updateSale(testUser, created.saleId, {
      customerType: "WHOLESALE_B2B",
      customerId: customer.id,
      invoiceNumber: "INV-TEST",
      saleDate: "2026-06-01",
      lines: [{ productId: product.id, quantity: "5.000", lineDiscountType: "PERCENTAGE", lineDiscountValue: "0" }],
      totalDiscountType: "PERCENTAGE",
      totalDiscountValue: "0",
    });
    expect(result.status).toBe("error");
    if (result.status === "error") {
      expect(result.fieldErrors["lines.0.quantity"]).toBeDefined();
    }
  });
});

describe("createSale — RF-24 (audit log)", () => {
  it("writes exactly one audit entry per successful sale", async () => {
    const product = await makeProduct({ name: "Audited Cheese", unit: "KG", wholesalePrice: "1000.00", stock: "10.000" });
    const customer = await makeCustomer();

    const before = await prisma.auditEntry.count({ where: { userId: testUser.id, action: "SALE_REGISTER" } });

    await createSale(testUser, {
      customerType: "WHOLESALE_B2B",
      customerId: customer.id,
      invoiceNumber: "INV-TEST",
      saleDate: "2026-06-01",
      lines: [{ productId: product.id, quantity: "1.000", lineDiscountType: "PERCENTAGE", lineDiscountValue: "0" }],
      totalDiscountType: "PERCENTAGE",
      totalDiscountValue: "0",
    });

    const after = await prisma.auditEntry.count({ where: { userId: testUser.id, action: "SALE_REGISTER" } });
    expect(after - before).toBe(1);
  });
});

describe("updateSale — requested extension: recompute the stock delta", () => {
  it("restores the old quantity and applies the new one, leaving stock correct", async () => {
    const product = await makeProduct({ name: "Edit Cheese", unit: "KG", wholesalePrice: "1000.00", stock: "20.000" });
    const customer = await makeCustomer();

    const created = await createSale(testUser, {
      customerType: "WHOLESALE_B2B",
      customerId: customer.id,
      invoiceNumber: "INV-TEST",
      saleDate: "2026-06-01",
      lines: [{ productId: product.id, quantity: "5.000", lineDiscountType: "PERCENTAGE", lineDiscountValue: "0" }],
      totalDiscountType: "PERCENTAGE",
      totalDiscountValue: "0",
    });
    expect(created.status).toBe("ok");
    if (created.status !== "ok") return;

    // 20 - 5 = 15 after creation.
    let stock = await prisma.stock.findUnique({ where: { productId: product.id } });
    expect(Number(stock!.currentQuantity)).toBe(15);

    const updated = await updateSale(testUser, created.saleId, {
      customerType: "WHOLESALE_B2B",
      customerId: customer.id,
      invoiceNumber: "INV-TEST",
      saleDate: "2026-06-01",
      lines: [{ productId: product.id, quantity: "8.000", lineDiscountType: "PERCENTAGE", lineDiscountValue: "0" }],
      totalDiscountType: "PERCENTAGE",
      totalDiscountValue: "0",
    });
    expect(updated.status).toBe("ok");

    // Restore +5 (back to 20), then decrement -8 (new quantity) = 12.
    stock = await prisma.stock.findUnique({ where: { productId: product.id } });
    expect(Number(stock!.currentQuantity)).toBe(12);

    const lines = await prisma.saleLine.findMany({ where: { saleId: created.saleId } });
    expect(lines).toHaveLength(1);
    expect(Number(lines[0]!.quantity)).toBe(8);
  });

  it("re-validates the new quantity against the true available stock, not the stale pre-edit figure", async () => {
    const product = await makeProduct({ name: "Edit Overdraft Cheese", unit: "KG", wholesalePrice: "1000.00", stock: "10.000" });
    const customer = await makeCustomer();

    const created = await createSale(testUser, {
      customerType: "WHOLESALE_B2B",
      customerId: customer.id,
      invoiceNumber: "INV-TEST",
      saleDate: "2026-06-01",
      lines: [{ productId: product.id, quantity: "10.000", lineDiscountType: "PERCENTAGE", lineDiscountValue: "0" }],
      totalDiscountType: "PERCENTAGE",
      totalDiscountValue: "0",
    });
    expect(created.status).toBe("ok");
    if (created.status !== "ok") return;

    // Stock is now 0. Editing to ask for 10.001 must fail — even though the
    // old line's 10.000 will be restored first, the restored total (10) is
    // still one thousandth short of the new request.
    await expect(
      updateSale(testUser, created.saleId, {
        customerType: "WHOLESALE_B2B",
        customerId: customer.id,
        invoiceNumber: "INV-TEST",
        saleDate: "2026-06-01",
        lines: [{ productId: product.id, quantity: "10.001", lineDiscountType: "PERCENTAGE", lineDiscountValue: "0" }],
        totalDiscountType: "PERCENTAGE",
        totalDiscountValue: "0",
      }),
    ).rejects.toBeInstanceOf(InsufficientStockError);

    // The failed edit must not have left stock partially restored.
    const stock = await prisma.stock.findUnique({ where: { productId: product.id } });
    expect(Number(stock!.currentQuantity)).toBe(0);
    const lines = await prisma.saleLine.findMany({ where: { saleId: created.saleId } });
    expect(Number(lines[0]!.quantity)).toBe(10);
  });

  it("re-copies unitPriceApplied from the current list price on edit (a deliberate change from RF-03's create-time freeze)", async () => {
    const product = await makeProduct({ name: "Edit Price Cheese", unit: "KG", wholesalePrice: "1000.00", stock: "20.000" });
    const customer = await makeCustomer();

    const created = await createSale(testUser, {
      customerType: "WHOLESALE_B2B",
      customerId: customer.id,
      invoiceNumber: "INV-TEST",
      saleDate: "2026-06-01",
      lines: [{ productId: product.id, quantity: "1.000", lineDiscountType: "PERCENTAGE", lineDiscountValue: "0" }],
      totalDiscountType: "PERCENTAGE",
      totalDiscountValue: "0",
    });
    expect(created.status).toBe("ok");
    if (created.status !== "ok") return;

    await prisma.listPrice.updateMany({
      where: { productId: product.id, customerType: "WHOLESALE_B2B" },
      data: { price: "2500.00" },
    });

    await updateSale(testUser, created.saleId, {
      customerType: "WHOLESALE_B2B",
      customerId: customer.id,
      invoiceNumber: "INV-TEST",
      saleDate: "2026-06-01",
      lines: [{ productId: product.id, quantity: "1.000", lineDiscountType: "PERCENTAGE", lineDiscountValue: "0" }],
      totalDiscountType: "PERCENTAGE",
      totalDiscountValue: "0",
    });

    const line = await prisma.saleLine.findFirst({ where: { saleId: created.saleId } });
    expect(Number(line!.unitPriceApplied)).toBe(2500);
  });

  it("reports not_found for a nonexistent sale", async () => {
    const product = await makeProduct({ name: "Nonexistent Sale Cheese", unit: "KG", wholesalePrice: "1000.00", stock: "10.000" });
    const result = await updateSale(testUser, "nonexistent-id", {
      customerType: "RETAIL_B2C",
      saleDate: "2026-06-01",
      lines: [{ productId: product.id, quantity: "1.000", lineDiscountType: "PERCENTAGE", lineDiscountValue: "0" }],
      totalDiscountType: "PERCENTAGE",
      totalDiscountValue: "0",
    });
    expect(result.status).toBe("not_found");
  });

  it("writes exactly one SALE_EDIT audit entry per edit", async () => {
    const product = await makeProduct({ name: "Audit Edit Cheese", unit: "KG", wholesalePrice: "1000.00", stock: "10.000" });
    const customer = await makeCustomer();
    const created = await createSale(testUser, {
      customerType: "WHOLESALE_B2B",
      customerId: customer.id,
      invoiceNumber: "INV-TEST",
      saleDate: "2026-06-01",
      lines: [{ productId: product.id, quantity: "1.000", lineDiscountType: "PERCENTAGE", lineDiscountValue: "0" }],
      totalDiscountType: "PERCENTAGE",
      totalDiscountValue: "0",
    });
    expect(created.status).toBe("ok");
    if (created.status !== "ok") return;

    const before = await prisma.auditEntry.count({ where: { userId: testUser.id, action: "SALE_EDIT" } });
    await updateSale(testUser, created.saleId, {
      customerType: "WHOLESALE_B2B",
      customerId: customer.id,
      invoiceNumber: "INV-TEST",
      saleDate: "2026-06-01",
      lines: [{ productId: product.id, quantity: "2.000", lineDiscountType: "PERCENTAGE", lineDiscountValue: "0" }],
      totalDiscountType: "PERCENTAGE",
      totalDiscountValue: "0",
    });
    const after = await prisma.auditEntry.count({ where: { userId: testUser.id, action: "SALE_EDIT" } });

    expect(after - before).toBe(1);
  });
});

describe("deleteSale — requested extension: restore stock, remove the sale", () => {
  it("restores every line's quantity to stock and removes the sale", async () => {
    const product = await makeProduct({ name: "Delete Sale Cheese", unit: "KG", wholesalePrice: "1000.00", stock: "20.000" });
    const customer = await makeCustomer();

    const created = await createSale(testUser, {
      customerType: "WHOLESALE_B2B",
      customerId: customer.id,
      invoiceNumber: "INV-TEST",
      saleDate: "2026-06-01",
      lines: [{ productId: product.id, quantity: "7.000", lineDiscountType: "PERCENTAGE", lineDiscountValue: "0" }],
      totalDiscountType: "PERCENTAGE",
      totalDiscountValue: "0",
    });
    expect(created.status).toBe("ok");
    if (created.status !== "ok") return;

    let stock = await prisma.stock.findUnique({ where: { productId: product.id } });
    expect(Number(stock!.currentQuantity)).toBe(13);

    const result = await deleteSale(testUser, created.saleId);
    expect(result.status).toBe("ok");

    stock = await prisma.stock.findUnique({ where: { productId: product.id } });
    expect(Number(stock!.currentQuantity)).toBe(20);
    expect(await prisma.sale.findUnique({ where: { id: created.saleId } })).toBeNull();
    expect(await prisma.saleLine.findMany({ where: { saleId: created.saleId } })).toHaveLength(0);
  });

  it("reports an error for a nonexistent sale", async () => {
    const result = await deleteSale(testUser, "nonexistent-id");
    expect(result.status).toBe("error");
  });

  it("writes exactly one SALE_DELETE audit entry", async () => {
    const product = await makeProduct({ name: "Audit Delete Sale Cheese", unit: "KG", wholesalePrice: "1000.00", stock: "10.000" });
    const customer = await makeCustomer();
    const created = await createSale(testUser, {
      customerType: "WHOLESALE_B2B",
      customerId: customer.id,
      invoiceNumber: "INV-TEST",
      saleDate: "2026-06-01",
      lines: [{ productId: product.id, quantity: "1.000", lineDiscountType: "PERCENTAGE", lineDiscountValue: "0" }],
      totalDiscountType: "PERCENTAGE",
      totalDiscountValue: "0",
    });
    expect(created.status).toBe("ok");
    if (created.status !== "ok") return;

    const before = await prisma.auditEntry.count({ where: { userId: testUser.id, action: "SALE_DELETE" } });
    await deleteSale(testUser, created.saleId);
    const after = await prisma.auditEntry.count({ where: { userId: testUser.id, action: "SALE_DELETE" } });

    expect(after - before).toBe(1);
  });
});
