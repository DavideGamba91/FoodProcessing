/**
 * Integration tests for the ordering and filtering the five list pages build.
 *
 * The component tests prove headers render links; only these prove Prisma
 * actually orders and filters correctly, which is the half that would ship
 * silently wrong.
 *
 * The expense rows are created once in beforeAll and removed once in
 * afterAll, deliberately: getStatsSummary() sums the *entire* Expense table
 * (RF-21 wants an all-time total) and Vitest runs files concurrently, so the
 * fewer times these rows appear and vanish, the smaller the window in which
 * the statistics suite can observe a moving total. See that file's header —
 * the race is a known property of aggregating over shared tables.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "@/lib/db";
import { parseSort, parseDateParam } from "@/lib/table-params";

const SUFFIX = `sortfilter-${Date.now()}`;
const createdProductIds: string[] = [];
const createdExpenseIds: string[] = [];
let categoryId: string;
let productCategoryId: string;
let userId: string;

beforeAll(async () => {
  const productCategory = await prisma.productCategory.findFirstOrThrow({ where: { active: true } });
  productCategoryId = productCategory.id;

  const products = await Promise.all(
    [
      { name: `zeta-${SUFFIX}`, unit: "KG" as const },
      { name: `alpha-${SUFFIX}`, unit: "PIECE" as const },
      { name: `middle-${SUFFIX}`, unit: "KG" as const },
    ].map((data) => prisma.product.create({ data: { ...data, categoryId: productCategoryId } })),
  );
  createdProductIds.push(...products.map((p) => p.id));

  const user = await prisma.user.upsert({
    where: { username: `test-${SUFFIX}` },
    update: {},
    create: { username: `test-${SUFFIX}`, passwordHash: "unused", role: "ADMINISTRATOR" },
  });
  userId = user.id;

  const category = await prisma.expenseCategory.findFirstOrThrow({ where: { active: true } });
  categoryId = category.id;

  const expenses = await Promise.all(
    [
      { date: new Date(Date.UTC(2026, 2, 1)), amount: "300.00", description: `first-${SUFFIX}` },
      { date: new Date(Date.UTC(2026, 2, 15)), amount: "100.00", description: `mid-${SUFFIX}` },
      { date: new Date(Date.UTC(2026, 2, 31)), amount: "200.00", description: `last-${SUFFIX}` },
    ].map((e) =>
      prisma.expense.create({
        data: {
          type: "GENERAL",
          description: e.description,
          amount: e.amount,
          date: e.date,
          categoryId,
          userId,
        },
      }),
    ),
  );
  createdExpenseIds.push(...expenses.map((e) => e.id));
});

afterAll(async () => {
  await prisma.expense.deleteMany({ where: { id: { in: createdExpenseIds } } });
  await prisma.product.deleteMany({ where: { id: { in: createdProductIds } } });
  await prisma.user.deleteMany({ where: { username: `test-${SUFFIX}` } });
});

describe("product ordering and filtering", () => {
  it("orders ascending by name", async () => {
    const rows = await prisma.product.findMany({
      where: { name: { contains: SUFFIX } },
      orderBy: { name: "asc" },
    });
    expect(rows.map((r) => r.name)).toEqual([
      `alpha-${SUFFIX}`,
      `middle-${SUFFIX}`,
      `zeta-${SUFFIX}`,
    ]);
  });

  it("orders descending by name", async () => {
    const rows = await prisma.product.findMany({
      where: { name: { contains: SUFFIX } },
      orderBy: { name: "desc" },
    });
    expect(rows.map((r) => r.name)).toEqual([
      `zeta-${SUFFIX}`,
      `middle-${SUFFIX}`,
      `alpha-${SUFFIX}`,
    ]);
  });

  it("filters by unit", async () => {
    const rows = await prisma.product.findMany({
      where: { name: { contains: SUFFIX }, unit: "KG" },
    });
    expect(rows).toHaveLength(2);
  });

  it("matches names case-insensitively, as the filter box does", async () => {
    const rows = await prisma.product.findMany({
      where: { name: { contains: `ALPHA-${SUFFIX}`, mode: "insensitive" } },
    });
    expect(rows).toHaveLength(1);
  });

  it("combines a filter with a sort, which is what the URL allows", async () => {
    const rows = await prisma.product.findMany({
      where: { name: { contains: SUFFIX }, unit: "KG" },
      orderBy: { name: "desc" },
    });
    expect(rows.map((r) => r.name)).toEqual([`zeta-${SUFFIX}`, `middle-${SUFFIX}`]);
  });

  it("filters by category", async () => {
    const rows = await prisma.product.findMany({
      where: { name: { contains: SUFFIX }, categoryId: productCategoryId },
    });
    expect(rows).toHaveLength(3);
  });

  it("orders by category name through the relation", async () => {
    const rows = await prisma.product.findMany({
      where: { name: { contains: SUFFIX } },
      include: { category: true },
      orderBy: { category: { name: "asc" } },
    });
    expect(rows).toHaveLength(3);
  });
});

describe("expense ordering and date-range filtering", () => {
  it("orders by amount ascending", async () => {
    const rows = await prisma.expense.findMany({
      where: { id: { in: createdExpenseIds } },
      orderBy: { amount: "asc" },
    });
    expect(rows.map((r) => Number(r.amount))).toEqual([100, 200, 300]);
  });

  it("includes both ends of an inclusive date range", async () => {
    // Built with the same conditional spread the pages use: under
    // exactOptionalPropertyTypes an explicit undefined is not a valid filter.
    const from = parseDateParam("2026-03-01");
    const to = parseDateParam("2026-03-31");
    const rows = await prisma.expense.findMany({
      where: {
        id: { in: createdExpenseIds },
        date: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) },
      },
      orderBy: { date: "asc" },
    });
    // Both boundary dates must be present: users reading "1st to 31st" expect
    // the 1st and the 31st included, not excluded.
    expect(rows).toHaveLength(3);
  });

  it("excludes rows outside the range", async () => {
    const from = parseDateParam("2026-03-10");
    const to = parseDateParam("2026-03-20");
    const rows = await prisma.expense.findMany({
      where: {
        id: { in: createdExpenseIds },
        date: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) },
      },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.description).toBe(`mid-${SUFFIX}`);
  });

  it("orders by category name through the relation", async () => {
    const rows = await prisma.expense.findMany({
      where: { id: { in: createdExpenseIds } },
      include: { category: true },
      orderBy: { category: { name: "asc" } },
    });
    expect(rows).toHaveLength(3);
  });
});

describe("param hardening", () => {
  it("never lets an unlisted sort key reach Prisma", () => {
    const sort = parseSort({ sort: '"; drop table "User"; --' }, ["name", "unit"], {
      key: "name",
      dir: "asc",
    });
    expect(sort.key).toBe("name");
  });

  it("rejects a non-calendar date rather than querying with a rolled-over one", () => {
    expect(parseDateParam("2026-02-31")).toBeUndefined();
  });

  it("builds a usable orderBy from a validated key", async () => {
    const sort = parseSort({ sort: "unit", dir: "desc" }, ["name", "unit"], {
      key: "name",
      dir: "asc",
    });
    const rows = await prisma.product.findMany({
      where: { name: { contains: SUFFIX } },
      orderBy: { [sort.key]: sort.dir },
    });
    // Postgres orders enums by declaration order (KG, PIECE), so desc puts
    // PIECE first — stable and predictable, just not alphabetical.
    expect(rows[0]?.unit).toBe("PIECE");
  });
});
