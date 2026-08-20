/** Integration tests against the real database, mirroring tests/expenses.integration.test.ts. */
import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { prisma } from "@/lib/db";
import { adjustStock } from "@/server/stock";
import type { CurrentUser } from "@/lib/auth/guard";

let testUser: CurrentUser;
let testCategoryId: string;
const createdProductIds: string[] = [];

beforeAll(async () => {
  const user = await prisma.user.upsert({
    where: { username: "test-stock-integration" },
    update: {},
    create: { username: "test-stock-integration", passwordHash: "unused", role: "ADMINISTRATOR" },
  });
  testUser = { id: user.id, username: user.username, role: user.role };

  const category = await prisma.productCategory.upsert({
    where: { name: "Test Stock Integration Category" },
    update: {},
    create: { name: "Test Stock Integration Category" },
  });
  testCategoryId = category.id;
});

afterEach(async () => {
  await prisma.stockMovement.deleteMany({ where: { productId: { in: createdProductIds } } });
  await prisma.stock.deleteMany({ where: { productId: { in: createdProductIds } } });
  await prisma.listPrice.deleteMany({ where: { productId: { in: createdProductIds } } });
  await prisma.product.deleteMany({ where: { id: { in: createdProductIds } } });
  await prisma.auditEntry.deleteMany({ where: { userId: testUser.id } });
  createdProductIds.length = 0;
});

afterAll(async () => {
  await prisma.user.delete({ where: { id: testUser.id } });
  await prisma.productCategory.delete({ where: { id: testCategoryId } });
  await prisma.$disconnect();
});

async function makeProduct(unit: "KG" | "PIECE", openingQuantity: string) {
  const product = await prisma.product.create({
    data: { name: `Stock Test Product ${Date.now()}-${Math.random()}`, unit, categoryId: testCategoryId },
  });
  createdProductIds.push(product.id);
  await prisma.stock.create({ data: { productId: product.id, unit, currentQuantity: openingQuantity } });
  return product;
}

describe("adjustStock — requested extension: correct the current quantity directly", () => {
  it("increases stock and records a positive signed MANUAL_ADJUSTMENT movement", async () => {
    const product = await makeProduct("KG", "10.000");

    const result = await adjustStock(testUser, { productId: product.id, newQuantity: "15.500" });
    expect(result.status).toBe("ok");

    const stock = await prisma.stock.findUnique({ where: { productId: product.id } });
    expect(Number(stock!.currentQuantity)).toBe(15.5);

    const movement = await prisma.stockMovement.findFirst({
      where: { productId: product.id, type: "MANUAL_ADJUSTMENT" },
      orderBy: { date: "desc" },
    });
    expect(Number(movement!.quantity)).toBe(5.5);
  });

  it("decreases stock and records a negative signed MANUAL_ADJUSTMENT movement", async () => {
    const product = await makeProduct("KG", "10.000");

    const result = await adjustStock(testUser, { productId: product.id, newQuantity: "4.250" });
    expect(result.status).toBe("ok");

    const stock = await prisma.stock.findUnique({ where: { productId: product.id } });
    expect(Number(stock!.currentQuantity)).toBe(4.25);

    const movement = await prisma.stockMovement.findFirst({
      where: { productId: product.id, type: "MANUAL_ADJUSTMENT" },
      orderBy: { date: "desc" },
    });
    expect(Number(movement!.quantity)).toBe(-5.75);
  });

  it("allows setting the quantity to exactly zero", async () => {
    const product = await makeProduct("KG", "3.000");

    const result = await adjustStock(testUser, { productId: product.id, newQuantity: "0" });
    expect(result.status).toBe("ok");

    const stock = await prisma.stock.findUnique({ where: { productId: product.id } });
    expect(Number(stock!.currentQuantity)).toBe(0);
  });

  it("rejects a new quantity equal to the current quantity", async () => {
    const product = await makeProduct("KG", "10.000");

    const result = await adjustStock(testUser, { productId: product.id, newQuantity: "10.000" });
    expect(result.status).toBe("error");

    const stock = await prisma.stock.findUnique({ where: { productId: product.id } });
    expect(Number(stock!.currentQuantity)).toBe(10);
  });

  it("rejects a non-integer quantity for a piece-based product", async () => {
    const product = await makeProduct("PIECE", "10");

    const result = await adjustStock(testUser, { productId: product.id, newQuantity: "10.5" });
    expect(result.status).toBe("error");
    if (result.status === "error") expect(result.field).toBe("newQuantity");
  });

  it("rejects a negative quantity", async () => {
    const product = await makeProduct("KG", "5.000");

    const result = await adjustStock(testUser, { productId: product.id, newQuantity: "-1.000" });
    expect(result.status).toBe("error");
  });

  it("reports an error for a nonexistent product", async () => {
    const result = await adjustStock(testUser, { productId: "nonexistent-id", newQuantity: "1.000" });
    expect(result.status).toBe("error");
    if (result.status === "error") expect(result.field).toBe("productId");
  });

  it("writes exactly one STOCK_ADJUSTMENT audit entry per adjustment", async () => {
    const product = await makeProduct("KG", "10.000");

    const before = await prisma.auditEntry.count({ where: { userId: testUser.id, action: "STOCK_ADJUSTMENT" } });
    await adjustStock(testUser, { productId: product.id, newQuantity: "12.000" });
    const after = await prisma.auditEntry.count({ where: { userId: testUser.id, action: "STOCK_ADJUSTMENT" } });

    expect(after - before).toBe(1);
  });
});
