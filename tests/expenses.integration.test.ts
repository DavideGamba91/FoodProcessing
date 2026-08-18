/** Integration tests against the real database, mirroring tests/sales.integration.test.ts. */
import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { prisma } from "@/lib/db";
import { createExpense, deleteExpense, SALARY_DEFAULT_CATEGORY_NAME } from "@/server/expenses";
import type { CurrentUser } from "@/lib/auth/guard";

let testUser: CurrentUser;
const createdExpenseIds: string[] = [];
const createdCategoryIds: string[] = [];

beforeAll(async () => {
  const user = await prisma.user.upsert({
    where: { username: "test-expenses-integration" },
    update: {},
    create: { username: "test-expenses-integration", passwordHash: "unused", role: "FINANCIAL_MANAGER" },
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

describe("createExpense — RF-19 general expense", () => {
  it("creates a general expense with an explicit category", async () => {
    const category = await prisma.expenseCategory.create({ data: { name: `Test Category ${Date.now()}` } });
    createdCategoryIds.push(category.id);

    const result = await createExpense(testUser, {
      type: "GENERAL",
      date: "2026-06-01",
      categoryId: category.id,
      amount: "1500.00",
      description: "Diesel for the generator",
    });

    expect(result.status).toBe("ok");
    if (result.status === "ok") {
      createdExpenseIds.push(result.expenseId);
      const expense = await prisma.expense.findUnique({ where: { id: result.expenseId } });
      expect(expense!.categoryId).toBe(category.id);
      expect(Number(expense!.amount)).toBe(1500);
      expect(expense!.description).toBe("Diesel for the generator");
    }
  });

  it("rejects a category that has been deactivated", async () => {
    const category = await prisma.expenseCategory.create({
      data: { name: `Inactive Category ${Date.now()}`, active: false },
    });
    createdCategoryIds.push(category.id);

    const result = await createExpense(testUser, {
      type: "GENERAL",
      date: "2026-06-01",
      categoryId: category.id,
      amount: "1500.00",
      description: "Should be rejected",
    });

    expect(result.status).toBe("error");
  });
});

describe("createExpense — RF-19 salary, RF-20 default category", () => {
  it("defaults to the Salaries category when none is given", async () => {
    const salariesCategory = await prisma.expenseCategory.findUnique({
      where: { name: SALARY_DEFAULT_CATEGORY_NAME },
    });
    expect(salariesCategory, "seed must include a 'Salaries' category").not.toBeNull();

    const result = await createExpense(testUser, {
      type: "SALARY",
      date: "2026-06-30",
      amount: "250000.00",
      employeeName: "Grace Banda",
      periodRef: "2026-06",
    });

    expect(result.status).toBe("ok");
    if (result.status === "ok") {
      createdExpenseIds.push(result.expenseId);
      const expense = await prisma.expense.findUnique({ where: { id: result.expenseId } });
      expect(expense!.categoryId).toBe(salariesCategory!.id);
      expect(expense!.employeeName).toBe("Grace Banda");
      expect(expense!.periodRef).toBe("2026-06");
      expect(expense!.description).toBeNull();
    }
  });
});

describe("createExpense — RF-24 audit log", () => {
  it("writes exactly one audit entry per expense", async () => {
    const category = await prisma.expenseCategory.create({ data: { name: `Audit Category ${Date.now()}` } });
    createdCategoryIds.push(category.id);

    const before = await prisma.auditEntry.count({ where: { userId: testUser.id, action: "EXPENSE_REGISTER" } });

    const result = await createExpense(testUser, {
      type: "GENERAL",
      date: "2026-06-01",
      categoryId: category.id,
      amount: "500.00",
      description: "Audited expense",
    });
    if (result.status === "ok") createdExpenseIds.push(result.expenseId);

    const after = await prisma.auditEntry.count({ where: { userId: testUser.id, action: "EXPENSE_REGISTER" } });
    expect(after - before).toBe(1);
  });
});

describe("deleteExpense — Admin/Financial Manager delete capability (requested extension)", () => {
  it("permanently removes the expense row", async () => {
    const category = await prisma.expenseCategory.create({ data: { name: `Delete Test Category ${Date.now()}` } });
    createdCategoryIds.push(category.id);

    const created = await createExpense(testUser, {
      type: "GENERAL",
      date: "2026-06-01",
      categoryId: category.id,
      amount: "750.00",
      description: "To be deleted",
    });
    expect(created.status).toBe("ok");
    if (created.status !== "ok") return;

    const result = await deleteExpense(testUser, created.expenseId);
    expect(result.status).toBe("ok");

    const stillThere = await prisma.expense.findUnique({ where: { id: created.expenseId } });
    expect(stillThere).toBeNull();
  });

  it("writes exactly one EXPENSE_DELETE audit entry", async () => {
    const category = await prisma.expenseCategory.create({ data: { name: `Delete Audit Category ${Date.now()}` } });
    createdCategoryIds.push(category.id);

    const created = await createExpense(testUser, {
      type: "GENERAL",
      date: "2026-06-01",
      categoryId: category.id,
      amount: "300.00",
      description: "Delete audit test",
    });
    expect(created.status).toBe("ok");
    if (created.status !== "ok") return;

    const before = await prisma.auditEntry.count({ where: { userId: testUser.id, action: "EXPENSE_DELETE" } });
    await deleteExpense(testUser, created.expenseId);
    const after = await prisma.auditEntry.count({ where: { userId: testUser.id, action: "EXPENSE_DELETE" } });

    expect(after - before).toBe(1);
  });

  it("reports an error for a nonexistent expense, without throwing", async () => {
    const result = await deleteExpense(testUser, "nonexistent-id");
    expect(result.status).toBe("error");
  });
});
