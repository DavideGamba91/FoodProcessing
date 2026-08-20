/**
 * Development seed data.
 *
 * Creates:
 *  - the 6 initial expense categories from SDD section 1 (Categoria di Spesa),
 *    translated to English per the EN-US interface requirement;
 *  - one user per role, so the RF-23 permission matrix can actually be exercised;
 *  - a few products with both price-list entries and an opening stock balance;
 *  - the RolePermission CRUD grid — one row per (role, section) pair. This is
 *    the *initial* matrix, not a hardcoded rule: an Administrator can change
 *    any of it at runtime via /users/permissions, so re-running this seed
 *    against a database with existing edits will overwrite them back to
 *    these defaults (upsert, same as everything else in this file).
 *
 * Idempotent: re-running upserts rather than duplicating.
 */
import { PrismaClient, Role, UnitOfMeasure, CustomerType } from "@prisma/client";
import { applyExpenseCategories, applyProductCategories, applyPermissionMatrix } from "./seed-data";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();


/** Development credentials only — never ship these to a real deployment. */
const USERS: Array<{ username: string; role: Role }> = [
  { username: "ceo", role: Role.CEO },
  { username: "admin", role: Role.ADMINISTRATOR },
  { username: "finance", role: Role.FINANCIAL_MANAGER },
  { username: "production", role: Role.PRODUCTION_MANAGER },
  { username: "supervisor", role: Role.ITALY_SUPERVISOR },
];

const DEV_PASSWORD = "password123";

const PRODUCTS: Array<{
  name: string;
  unit: UnitOfMeasure;
  category: string;
  wholesale: string;
  retail: string;
  openingStock: string;
}> = [
  { name: "Scamorza", unit: UnitOfMeasure.KG, category: "Cheese", wholesale: "4500.00", retail: "5200.00", openingStock: "40.500" },
  { name: "Aged Cheese", unit: UnitOfMeasure.KG, category: "Cheese", wholesale: "7800.00", retail: "9000.00", openingStock: "18.250" },
  { name: "Fresh Ricotta", unit: UnitOfMeasure.KG, category: "Cheese", wholesale: "3200.00", retail: "3900.00", openingStock: "25.000" },
  { name: "Yoghurt Cup", unit: UnitOfMeasure.PIECE, category: "Dairy", wholesale: "850.00", retail: "1100.00", openingStock: "300" },
  { name: "Butter Block", unit: UnitOfMeasure.PIECE, category: "Dairy", wholesale: "2400.00", retail: "2900.00", openingStock: "120" },
];

async function main() {
  console.log("Seeding database...");

  const categoryCount = await applyExpenseCategories(prisma);
  console.log(`  expense categories: ${categoryCount}`);

  const productCategoryCount = await applyProductCategories(prisma);
  console.log(`  product categories: ${productCategoryCount}`);

  const passwordHash = await bcrypt.hash(DEV_PASSWORD, 10);
  const users: Record<string, string> = {};
  for (const { username, role } of USERS) {
    const user = await prisma.user.upsert({
      where: { username },
      update: { role, active: true },
      create: { username, passwordHash, role, active: true },
    });
    users[username] = user.id;
  }
  console.log(`  users: ${USERS.length} (password for all: ${DEV_PASSWORD})`);

  // Prices are attributed to the CEO, who is authorised to set them (RF-01).
  const priceAuthorId = users["ceo"];
  if (!priceAuthorId) throw new Error("CEO user was not created");

  for (const p of PRODUCTS) {
    const category = await prisma.productCategory.upsert({
      where: { name: p.category },
      update: { active: true },
      create: { name: p.category, active: true },
    });

    const product = await prisma.product.upsert({
      where: { name: p.name },
      update: { unit: p.unit, active: true, categoryId: category.id },
      create: { name: p.name, unit: p.unit, active: true, categoryId: category.id },
    });

    for (const [customerType, price] of [
      [CustomerType.WHOLESALE_B2B, p.wholesale],
      [CustomerType.RETAIL_B2C, p.retail],
    ] as const) {
      await prisma.listPrice.upsert({
        where: { productId_customerType: { productId: product.id, customerType } },
        update: { price, updatedById: priceAuthorId },
        create: { productId: product.id, customerType, price, updatedById: priceAuthorId },
      });
    }

    await prisma.stock.upsert({
      where: { productId: product.id },
      update: { unit: p.unit },
      create: { productId: product.id, currentQuantity: p.openingStock, unit: p.unit },
    });
  }
  console.log(`  products: ${PRODUCTS.length} (each with 2 prices + opening stock)`);

  await prisma.customer.upsert({
    where: { id: "seed-customer-lilongwe" },
    update: {},
    create: {
      id: "seed-customer-lilongwe",
      name: "Lilongwe Grocers Ltd",
      address: "12 Kamuzu Procession Road, Lilongwe",
      contactName: "Grace Banda",
      contactEmail: "grace.banda@example.mw",
      contactPhone: "+265 1 234 567",
    },
  });
  console.log("  customers: 1");

  const grantCount = await applyPermissionMatrix(prisma);
  console.log(`  permission grants: ${grantCount} (${Object.values(Role).length} roles x 7 sections)`);

  console.log("Seed complete.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
