/** Integration tests against the real database, mirroring tests/expenses.integration.test.ts. */
import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { prisma } from "@/lib/db";
import { deleteCustomer } from "@/server/customers";
import { createSale } from "@/server/sales";
import type { CurrentUser } from "@/lib/auth/guard";

let testUser: CurrentUser;
let testCategoryId: string;
const createdCustomerIds: string[] = [];
const createdProductIds: string[] = [];
const createdSaleIds: string[] = [];

beforeAll(async () => {
  const user = await prisma.user.upsert({
    where: { username: "test-customers-integration" },
    update: {},
    create: { username: "test-customers-integration", passwordHash: "unused", role: "ADMINISTRATOR" },
  });
  testUser = { id: user.id, username: user.username, role: user.role };

  const category = await prisma.productCategory.upsert({
    where: { name: "Test Customers Integration Category" },
    update: {},
    create: { name: "Test Customers Integration Category" },
  });
  testCategoryId = category.id;
});

afterEach(async () => {
  await prisma.stockMovement.deleteMany({ where: { saleId: { in: createdSaleIds } } });
  await prisma.saleLine.deleteMany({ where: { saleId: { in: createdSaleIds } } });
  await prisma.sale.deleteMany({ where: { id: { in: createdSaleIds } } });
  await prisma.customer.deleteMany({ where: { id: { in: createdCustomerIds } } });
  await prisma.stockMovement.deleteMany({ where: { productId: { in: createdProductIds } } });
  await prisma.stock.deleteMany({ where: { productId: { in: createdProductIds } } });
  await prisma.listPrice.deleteMany({ where: { productId: { in: createdProductIds } } });
  await prisma.product.deleteMany({ where: { id: { in: createdProductIds } } });
  await prisma.auditEntry.deleteMany({ where: { userId: testUser.id } });
  createdCustomerIds.length = 0;
  createdProductIds.length = 0;
  createdSaleIds.length = 0;
});

afterAll(async () => {
  await prisma.user.delete({ where: { id: testUser.id } });
  await prisma.productCategory.delete({ where: { id: testCategoryId } });
  await prisma.$disconnect();
});

async function makeCustomer() {
  const customer = await prisma.customer.create({
    data: {
      name: `Test Customer ${Date.now()}-${Math.random()}`,
      address: "1 Test St",
      contactName: "Test",
      contactEmail: "test@example.com",
      contactPhone: "123",
    },
  });
  createdCustomerIds.push(customer.id);
  return customer;
}

async function makeProduct() {
  const product = await prisma.product.create({
    data: { name: `Cust Test Product ${Date.now()}-${Math.random()}`, unit: "KG", categoryId: testCategoryId },
  });
  createdProductIds.push(product.id);
  await prisma.listPrice.create({
    data: { productId: product.id, customerType: "WHOLESALE_B2B", price: "100.00", updatedById: testUser.id },
  });
  await prisma.stock.create({ data: { productId: product.id, unit: "KG", currentQuantity: "50.000" } });
  return product;
}

describe("deleteCustomer — requested extension", () => {
  it("deletes a customer with no sales history", async () => {
    const customer = await makeCustomer();

    const result = await deleteCustomer(testUser, customer.id);
    expect(result.status).toBe("ok");

    expect(await prisma.customer.findUnique({ where: { id: customer.id } })).toBeNull();
    createdCustomerIds.splice(createdCustomerIds.indexOf(customer.id), 1);
  });

  it("blocks deletion of a customer with any sales history", async () => {
    const customer = await makeCustomer();
    const product = await makeProduct();

    const saleResult = await createSale(testUser, {
      customerType: "WHOLESALE_B2B",
      customerId: customer.id,
      invoiceNumber: "INV-TEST",
      saleDate: "2026-06-01",
      lines: [{ productId: product.id, quantity: "1.000", lineDiscountType: "PERCENTAGE", lineDiscountValue: "0" }],
      totalDiscountType: "PERCENTAGE",
      totalDiscountValue: "0",
    });
    expect(saleResult.status).toBe("ok");
    if (saleResult.status === "ok") createdSaleIds.push(saleResult.saleId);

    const result = await deleteCustomer(testUser, customer.id);
    expect(result.status).toBe("error");

    expect(await prisma.customer.findUnique({ where: { id: customer.id } })).not.toBeNull();
  });

  it("reports an error for a nonexistent customer", async () => {
    const result = await deleteCustomer(testUser, "nonexistent-id");
    expect(result.status).toBe("error");
  });

  it("writes exactly one CUSTOMER_DELETE audit entry", async () => {
    const customer = await makeCustomer();

    const before = await prisma.auditEntry.count({ where: { userId: testUser.id, action: "CUSTOMER_DELETE" } });
    await deleteCustomer(testUser, customer.id);
    const after = await prisma.auditEntry.count({ where: { userId: testUser.id, action: "CUSTOMER_DELETE" } });

    expect(after - before).toBe(1);
    createdCustomerIds.splice(createdCustomerIds.indexOf(customer.id), 1);
  });
});
