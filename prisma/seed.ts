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
import { PrismaClient, Role, UnitOfMeasure, CustomerType, PermissionSection } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

interface Grant {
  canCreate?: boolean;
  canRead?: boolean;
  canUpdate?: boolean;
  canDelete?: boolean;
}

/**
 * The starting CRUD matrix, carrying forward every decision already
 * documented in the (now retired) hardcoded src/lib/auth/permissions.ts
 * table, translated from the old NONE/READ/WRITE levels:
 *   - WRITE on a section that only ever creates new records (Price List's
 *     product creation, Sales/Stock's sale+load registration, Expenses'
 *     registration, Users' creation) becomes canCreate: true, canRead: true.
 *   - WRITE on a section with an edit flow (Customers' edit page, price
 *     edits, category deactivation, user role/active changes) additionally
 *     sets canUpdate: true.
 *   - READ-only stays canRead: true only.
 *   - New per this feature request: Administrator and Financial Manager
 *     both get canDelete: true on EXPENSES (expense deletion did not exist
 *     before this seed).
 *   - The Administrator is a superuser: full CRUD on every section except
 *     AUDIT_LOG (append-only, no write capability exists for any role).
 *   - CEO and Administrator both have canCreate on SALES_STOCK — the
 *     resolved SDD contradiction (section 2.3 permits CEO/Admin to
 *     register a sale, overriding section 3's stricter READ-only table).
 */
const PERMISSION_MATRIX: Record<Role, Partial<Record<PermissionSection, Grant>>> = {
  CEO: {
    // canDelete: only a product never sold can actually be removed
    // (deleteProduct() enforces this) — the grant is what lets the role
    // attempt it at all, not a bypass of that rule.
    PRICE_LIST: { canCreate: true, canRead: true, canUpdate: true, canDelete: true },
    SALES_STOCK: { canCreate: true, canRead: true, canUpdate: true, canDelete: true },
    EXPENSES: { canRead: true },
    EXPENSE_CATEGORIES: { canRead: true },
    STATISTICS: { canRead: true },
    AUDIT_LOG: {},
    USERS: {},
  },
  ADMINISTRATOR: {
    PRICE_LIST: { canCreate: true, canRead: true, canUpdate: true, canDelete: true },
    SALES_STOCK: { canCreate: true, canRead: true, canUpdate: true, canDelete: true },
    EXPENSES: { canCreate: true, canRead: true, canUpdate: true, canDelete: true },
    EXPENSE_CATEGORIES: { canCreate: true, canRead: true, canUpdate: true },
    // Superuser: canUpdate is a no-op beyond canRead (Statistics has no
    // editable fields), set anyway so the matrix is internally consistent
    // — "superuser" means write capability everywhere one exists, not
    // write-except-where-it-happens-not-to-matter.
    STATISTICS: { canRead: true, canUpdate: true },
    AUDIT_LOG: { canRead: true },
    USERS: { canCreate: true, canRead: true, canUpdate: true },
  },
  FINANCIAL_MANAGER: {
    PRICE_LIST: { canRead: true },
    SALES_STOCK: { canRead: true },
    EXPENSES: { canCreate: true, canRead: true, canUpdate: true, canDelete: true },
    EXPENSE_CATEGORIES: { canRead: true },
    STATISTICS: { canRead: true },
    AUDIT_LOG: {},
    USERS: {},
  },
  PRODUCTION_MANAGER: {
    PRICE_LIST: { canRead: true },
    // Requested extension: Customers/Sales/Stock records can be edited or
    // deleted — Production Manager is the role that registers them in the
    // first place, so it also gets canUpdate/canDelete on the same
    // SALES_STOCK section.
    SALES_STOCK: { canCreate: true, canRead: true, canUpdate: true, canDelete: true },
    EXPENSES: {},
    EXPENSE_CATEGORIES: { canRead: true },
    STATISTICS: {},
    AUDIT_LOG: {},
    USERS: {},
  },
  ITALY_SUPERVISOR: {
    PRICE_LIST: { canRead: true },
    SALES_STOCK: { canRead: true },
    EXPENSES: { canRead: true },
    EXPENSE_CATEGORIES: { canRead: true },
    STATISTICS: { canRead: true },
    AUDIT_LOG: {},
    USERS: {},
  },
};

/** SDD: Materie prime, Imballaggi, Stipendi, Utenze, Manutenzione, Altro. */
const EXPENSE_CATEGORIES = [
  "Raw materials",
  "Packaging",
  "Salaries",
  "Utilities",
  "Maintenance",
  "Other",
];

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
  wholesale: string;
  retail: string;
  openingStock: string;
}> = [
  { name: "Scamorza", unit: UnitOfMeasure.KG, wholesale: "4500.00", retail: "5200.00", openingStock: "40.500" },
  { name: "Aged Cheese", unit: UnitOfMeasure.KG, wholesale: "7800.00", retail: "9000.00", openingStock: "18.250" },
  { name: "Fresh Ricotta", unit: UnitOfMeasure.KG, wholesale: "3200.00", retail: "3900.00", openingStock: "25.000" },
  { name: "Yoghurt Cup", unit: UnitOfMeasure.PIECE, wholesale: "850.00", retail: "1100.00", openingStock: "300" },
  { name: "Butter Block", unit: UnitOfMeasure.PIECE, wholesale: "2400.00", retail: "2900.00", openingStock: "120" },
];

async function main() {
  console.log("Seeding database...");

  for (const name of EXPENSE_CATEGORIES) {
    await prisma.expenseCategory.upsert({
      where: { name },
      update: { active: true },
      create: { name, active: true },
    });
  }
  console.log(`  expense categories: ${EXPENSE_CATEGORIES.length}`);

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
    const product = await prisma.product.upsert({
      where: { name: p.name },
      update: { unit: p.unit, active: true },
      create: { name: p.name, unit: p.unit, active: true },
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

  let grantCount = 0;
  for (const role of Object.values(Role)) {
    for (const section of Object.values(PermissionSection)) {
      const grant = PERMISSION_MATRIX[role][section] ?? {};
      await prisma.rolePermission.upsert({
        where: { role_section: { role, section } },
        update: {
          canCreate: grant.canCreate ?? false,
          canRead: grant.canRead ?? false,
          canUpdate: grant.canUpdate ?? false,
          canDelete: grant.canDelete ?? false,
        },
        create: {
          role,
          section,
          canCreate: grant.canCreate ?? false,
          canRead: grant.canRead ?? false,
          canUpdate: grant.canUpdate ?? false,
          canDelete: grant.canDelete ?? false,
        },
      });
      grantCount++;
    }
  }
  console.log(`  permission grants: ${grantCount} (${Object.values(Role).length} roles x ${Object.values(PermissionSection).length} sections)`);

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
