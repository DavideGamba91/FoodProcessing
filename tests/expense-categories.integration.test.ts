/** Integration tests against the real database, mirroring tests/customers.integration.test.ts. */
import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { prisma } from "@/lib/db";
import {
  activateExpenseCategory,
  deactivateExpenseCategory,
  deleteExpenseCategory,
} from "@/server/expense-categories";
import { createExpense } from "@/server/expenses";
import type { CurrentUser } from "@/lib/auth/guard";

let testUser: CurrentUser;
const createdCategoryIds: string[] = [];
const createdExpenseIds: string[] = [];

beforeAll(async () => {
  const user = await prisma.user.upsert({
    where: { username: "test-expense-categories-integration" },
    update: {},
    create: { username: "test-expense-categories-integration", passwordHash: "unused", role: "ADMINISTRATOR" },
  });
  testUser = { id: user.id, username: user.username, role: user.role };
});

afterEach(async () => {
  await prisma.auditEntry.deleteMany({ where: { userId: testUser.id } });
  await prisma.expense.deleteMany({ where: { id: { in: createdExpenseIds } } });
  await prisma.expenseCategory.deleteMany({ where: { id: { in: createdCategoryIds } } });
  createdExpenseIds.length = 0;
  createdCategoryIds.length = 0;
});

afterAll(async () => {
  await prisma.user.delete({ where: { id: testUser.id } });
  await prisma.$disconnect();
});

async function makeCategory(active = true) {
  const category = await prisma.expenseCategory.create({
    data: { name: `Test Category ${Date.now()}-${Math.random()}`, active },
  });
  createdCategoryIds.push(category.id);
  return category;
}

describe("activateExpenseCategory — requested extension", () => {
  it("reactivates a deactivated category", async () => {
    const category = await makeCategory(false);

    const result = await activateExpenseCategory(testUser, category.id);
    expect(result.status).toBe("ok");

    const updated = await prisma.expenseCategory.findUnique({ where: { id: category.id } });
    expect(updated!.active).toBe(true);
  });

  it("reports an error for a nonexistent category", async () => {
    const result = await activateExpenseCategory(testUser, "nonexistent-id");
    expect(result.status).toBe("error");
  });

  it("writes exactly one EXPENSE_CATEGORY_MANAGEMENT audit entry", async () => {
    const category = await makeCategory(false);

    const before = await prisma.auditEntry.count({
      where: { userId: testUser.id, action: "EXPENSE_CATEGORY_MANAGEMENT" },
    });
    await activateExpenseCategory(testUser, category.id);
    const after = await prisma.auditEntry.count({
      where: { userId: testUser.id, action: "EXPENSE_CATEGORY_MANAGEMENT" },
    });

    expect(after - before).toBe(1);
  });
});

describe("deactivateExpenseCategory", () => {
  it("deactivates an active category", async () => {
    const category = await makeCategory(true);

    const result = await deactivateExpenseCategory(testUser, category.id);
    expect(result.status).toBe("ok");

    const updated = await prisma.expenseCategory.findUnique({ where: { id: category.id } });
    expect(updated!.active).toBe(false);
  });

  it("writes exactly one EXPENSE_CATEGORY_MANAGEMENT audit entry", async () => {
    const category = await makeCategory(true);

    const before = await prisma.auditEntry.count({
      where: { userId: testUser.id, action: "EXPENSE_CATEGORY_MANAGEMENT" },
    });
    await deactivateExpenseCategory(testUser, category.id);
    const after = await prisma.auditEntry.count({
      where: { userId: testUser.id, action: "EXPENSE_CATEGORY_MANAGEMENT" },
    });

    expect(after - before).toBe(1);
  });
});

describe("deleteExpenseCategory — requested extension", () => {
  it("deletes a category with no expense history", async () => {
    const category = await makeCategory();

    const result = await deleteExpenseCategory(testUser, category.id);
    expect(result.status).toBe("ok");

    expect(await prisma.expenseCategory.findUnique({ where: { id: category.id } })).toBeNull();
    createdCategoryIds.splice(createdCategoryIds.indexOf(category.id), 1);
  });

  it("blocks deletion of a category with any expense history", async () => {
    const category = await makeCategory();

    const expenseResult = await createExpense(testUser, {
      type: "GENERAL",
      date: "2026-06-01",
      categoryId: category.id,
      amount: "500.00",
      description: "Blocks category deletion",
    });
    expect(expenseResult.status).toBe("ok");
    if (expenseResult.status === "ok") createdExpenseIds.push(expenseResult.expenseId);

    const result = await deleteExpenseCategory(testUser, category.id);
    expect(result.status).toBe("error");

    expect(await prisma.expenseCategory.findUnique({ where: { id: category.id } })).not.toBeNull();
  });

  it("reports an error for a nonexistent category", async () => {
    const result = await deleteExpenseCategory(testUser, "nonexistent-id");
    expect(result.status).toBe("error");
  });

  it("writes exactly one EXPENSE_CATEGORY_MANAGEMENT audit entry", async () => {
    const category = await makeCategory();

    const before = await prisma.auditEntry.count({
      where: { userId: testUser.id, action: "EXPENSE_CATEGORY_MANAGEMENT" },
    });
    await deleteExpenseCategory(testUser, category.id);
    const after = await prisma.auditEntry.count({
      where: { userId: testUser.id, action: "EXPENSE_CATEGORY_MANAGEMENT" },
    });

    expect(after - before).toBe(1);
    createdCategoryIds.splice(createdCategoryIds.indexOf(category.id), 1);
  });
});
