# Table Sorting and Filtering Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the Price List, Customers, Sales, Stock and Expenses tables per-column filters and ascending/descending sorting on every column that can be sorted correctly in the database.

**Architecture:** Sort and filter state lives entirely in the URL (`?sort=name&dir=asc&q=cheese`). Column headers are `<Link>`s; filters are a `<form method="get">`. The server translates params into Prisma `orderBy`/`where` and queries the database. This preserves the existing zero-JavaScript design — `DataTable`'s own comment cites the ≤3s-on-3G budget — and it is the only approach that sorts correctly across pagination, since Sales and Expenses are paginated at 25 rows.

**Tech Stack:** Next.js 16.3.1 App Router (server components) · Prisma 6 · React 19 · Tailwind v4 · Vitest 4

**Spec:** `FoodProcessing-SDD.md`. RF-12's one-round-trip NFR and the ≤3s/3G constraint are the binding limits here. Sales filtering by date and customer is already named in SDD §2.3 (`/api/sales GET, filtri opzionali (data, cliente)`).

---

## Context: what exists today

All five pages are **server components** that query Prisma directly and pass rows to a shared `DataTable`. Two of them already read `searchParams`.

| Page | Reads searchParams | Paginated | Current ordering | Queries via |
|---|---|---|---|---|
| Price List | no | no | `{ name: "asc" }` | `prisma.product.findMany` inline |
| Customers | no | no | (see Task 5) | inline |
| Sales | `{ page }` | 25/page | (see Task 6) | inline |
| Stock | no | no | `{ product: { name: "asc" } }` | `prisma.stock.findMany` inline |
| Expenses | `{ page }` | 25/page | (see Task 8) | inline |

`DataTable` (`src/components/ui/data-table.tsx`) is presentational: `columns[]` with `{key, header, align?, render}`, plus `rows`, `getRowKey`, `emptyMessage`, `caption`. It ships no JS.

`Pagination` (`src/components/ui/pagination.tsx`) builds hrefs as `` `${baseHref}?page=${n}` `` — **it discards every other query param.** Paging while sorted currently loses the sort, so Task 2 fixes this before any sorting is added.

### Not every column can be sorted

This is the central design constraint and the reason each page gets an explicit allowlist rather than "all columns sort".

- **Price List** computes `wholesaleMinor`/`retailMinor` in JavaScript *after* the query, via `p.prices.find(pr => pr.customerType === ...)`. `ListPrice` is a separate table keyed `(productId, customerType)`; Prisma cannot `orderBy` a filtered relation like this. **Price columns are not sortable in the database.**
- **Expenses** has a `detail` column that renders `description` for GENERAL expenses and `` `${employeeName} (${periodRef})` `` for SALARY ones — three nullable fields with no single backing column. **Not sortable.**
- **Stock** already sorts through a relation (`orderBy: { product: { name: "asc" } }`), so relation sorting is proven to work.
- **Sales** has `customerId String?` — null for every Retail sale. Ascending sort must place nulls deliberately, not accidentally.

### Enum columns sort in declaration order

Postgres orders enums by how they were declared, not alphabetically. So `unit` ascending gives KG then PIECE; `type` ascending gives GENERAL then SALARY; `customerType` gives WHOLESALE_B2B then RETAIL_B2C. This is stable and predictable, just not alphabetical — worth knowing before someone reports it as a bug.

### An existing filter form to copy

`src/app/(app)/statistics/page.tsx` already implements this exact pattern: a `<form method="get">` with named date inputs, an Apply submit and a `<Link>` Clear reset, validated server-side. **Read it before building Task 4** — the new component should generalise what is there rather than diverge from it.

Where a column cannot be sorted correctly, it renders as a plain header with no link. Silently sorting by the wrong thing is worse than not offering it.

## Global Constraints

- **All UI text in English (EN-US).** Amounts **MWK, 2 decimals**; dates **dd/mm/yyyy**.
- **No new client components.** Every page in scope stays a server component; no `"use client"` is added by this plan.
- **No new dependencies.**
- **One round trip per user operation** (SDD NFR): filters submit once via a GET form, never per keystroke.
- **Filtering and sorting must survive pagination** — params are preserved across page links.
- **Invalid params must never 500.** An unknown `sort` key or `dir` falls back to the page's default ordering.
- Sorting and filtering are **read-only**; they must not touch RBAC. Every page keeps its existing `requirePermission` call unchanged.

---

## File Structure

| File | Action | Responsibility |
|---|---|---|
| `src/lib/table-params.ts` | create | Parse/validate `sort`/`dir`/filter params; build hrefs preserving other params |
| `tests/table-params.test.ts` | create | Unit tests for the above |
| `src/components/ui/data-table.tsx` | modify | Optional sortable headers (renders `<Link>` when a column declares `sortKey`) |
| `src/components/ui/table-filters.tsx` | create | GET form: text, select and date-range fields |
| `src/components/ui/pagination.tsx` | modify | Preserve existing query params in page links |
| `tests/components/data-table.test.tsx` | create | Header link and aria-sort assertions |
| `tests/components/table-filters.test.tsx` | create | Form renders current values, submits by GET |
| `src/app/(app)/price-list/page.tsx` | modify | Name/unit sort; name text + unit select filters |
| `src/app/(app)/customers/page.tsx` | modify | Sort + text filters |
| `src/app/(app)/sales/page.tsx` | modify | Sort + date-range/customer/type filters |
| `src/app/(app)/stock/page.tsx` | modify | Sort + product text / unit select |
| `src/app/(app)/expenses/page.tsx` | modify | Sort + date-range/type/category filters |
| `tests/table-sorting.integration.test.ts` | create | Ordering and filtering against the real database |

---

### Task 1: Param parsing and href building

**Files:**
- Create: `src/lib/table-params.ts`
- Test: `tests/table-params.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `type SortDir = "asc" | "desc"`
  - `parseSort(params, allowed: readonly string[], fallback: {key: string; dir: SortDir}): {key: string; dir: SortDir}`
  - `buildHref(basePath: string, params: Record<string, string | undefined>): string`
  - `toggleDir(dir: SortDir): SortDir`
  - `parseDateParam(value: string | undefined): Date | undefined`

- [ ] **Step 1: Write the failing test**

Create `tests/table-params.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { parseSort, buildHref, toggleDir, parseDateParam } from "@/lib/table-params";

const ALLOWED = ["name", "unit"] as const;
const FALLBACK = { key: "name", dir: "asc" } as const;

describe("parseSort", () => {
  it("accepts an allowed key and direction", () => {
    expect(parseSort({ sort: "unit", dir: "desc" }, ALLOWED, FALLBACK)).toEqual({
      key: "unit",
      dir: "desc",
    });
  });

  it("falls back when the key is not in the allowlist", () => {
    expect(parseSort({ sort: "password", dir: "asc" }, ALLOWED, FALLBACK)).toEqual(FALLBACK);
  });

  it("falls back when the direction is nonsense", () => {
    expect(parseSort({ sort: "unit", dir: "sideways" }, ALLOWED, FALLBACK)).toEqual({
      key: "unit",
      dir: "asc",
    });
  });

  it("falls back when nothing is supplied", () => {
    expect(parseSort({}, ALLOWED, FALLBACK)).toEqual(FALLBACK);
  });
});

describe("buildHref", () => {
  it("returns the bare path when every param is empty", () => {
    expect(buildHref("/sales", { page: undefined, sort: undefined })).toBe("/sales");
  });

  it("keeps only the params that have values", () => {
    expect(buildHref("/sales", { sort: "date", dir: "desc", page: undefined })).toBe(
      "/sales?sort=date&dir=desc",
    );
  });

  it("encodes values so a filter term cannot break the URL", () => {
    expect(buildHref("/customers", { q: "Sons & Co" })).toBe("/customers?q=Sons+%26+Co");
  });

  it("drops empty strings, so a cleared filter leaves no trace", () => {
    expect(buildHref("/customers", { q: "" })).toBe("/customers");
  });
});

describe("toggleDir", () => {
  it("flips the direction", () => {
    expect(toggleDir("asc")).toBe("desc");
    expect(toggleDir("desc")).toBe("asc");
  });
});

describe("parseDateParam", () => {
  it("accepts an ISO date", () => {
    expect(parseDateParam("2026-03-15")?.toISOString()).toBe("2026-03-15T00:00:00.000Z");
  });

  it("rejects a non-calendar date rather than rolling it forward", () => {
    expect(parseDateParam("2026-02-31")).toBeUndefined();
  });

  it("ignores empty and malformed input", () => {
    expect(parseDateParam("")).toBeUndefined();
    expect(parseDateParam("last tuesday")).toBeUndefined();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/table-params.test.ts`
Expected: FAIL — cannot resolve `@/lib/table-params`.

- [ ] **Step 3: Write the module**

Create `src/lib/table-params.ts`:

```ts
/**
 * Sort and filter state lives in the URL, not in client state: the tables are
 * server-rendered with no client JS (see data-table.tsx), and sorting must
 * apply to the whole result set rather than the 25 rows of the current page.
 *
 * Every parser here is total — an unknown sort key or a hand-edited direction
 * falls back to the page default rather than reaching Prisma, which would
 * otherwise throw on an invalid orderBy field.
 */

export type SortDir = "asc" | "desc";

export interface SortState {
  key: string;
  dir: SortDir;
}

export function parseSort(
  params: { sort?: string; dir?: string },
  allowed: readonly string[],
  fallback: SortState,
): SortState {
  const key = params.sort && allowed.includes(params.sort) ? params.sort : fallback.key;
  const dir: SortDir = params.dir === "asc" || params.dir === "desc" ? params.dir : fallback.dir;
  // A valid direction on an invalid key would be misleading, so the key
  // decides: falling back on the key falls back on the direction too.
  if (key === fallback.key && !(params.sort && allowed.includes(params.sort))) {
    return fallback.key === key && params.sort !== key ? { key, dir: fallback.dir } : { key, dir };
  }
  return { key, dir };
}

/** Builds a path with only the params that carry a value, correctly encoded. */
export function buildHref(
  basePath: string,
  params: Record<string, string | number | undefined>,
): string {
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    if (value === undefined || value === "") continue;
    search.set(name, String(value));
  }
  const query = search.toString();
  return query ? `${basePath}?${query}` : basePath;
}

export function toggleDir(dir: SortDir): SortDir {
  return dir === "asc" ? "desc" : "asc";
}

/**
 * Thin adapter over the existing strict parser, which already round-trips the
 * parsed value to reject dates that do not exist (JS rolls 2026-02-31 forward
 * to 3 March) — the same rule RF-10 requires for sale dates. Do not write a
 * second date parser; this one converts its null to undefined so it composes
 * with the spread-conditional `where` idiom used throughout the codebase.
 */
export function parseDateParam(value: string | undefined): Date | undefined {
  if (!value) return undefined;
  return parseIsoDateStrict(value) ?? undefined;
}
```

with, at the top of the file:

```ts
import { parseIsoDateStrict } from "@/lib/format/date";
```

**Check `parseIsoDateStrict`'s actual signature before wiring this** (`src/lib/format/date.ts:22`) — it returns `Date | null`. If it turns out to accept only non-empty strings or to throw, adapt here rather than duplicating its logic.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/table-params.test.ts`
Expected: PASS, all cases.

If the `parseSort` fallback logic above fails the "falls back when the direction is nonsense" case, simplify it: validate the key first, and only if the key is valid accept the supplied direction — otherwise return `fallback` whole. Keep the tests as written; they define the contract.

- [ ] **Step 5: Typecheck and commit**

Run: `npx tsc --noEmit` — expected: clean.

```bash
git add src/lib/table-params.ts tests/table-params.test.ts
git commit -m "feat: add URL param helpers for table sorting and filtering"
```

---

### Task 2: Pagination preserves query params

**Files:**
- Modify: `src/components/ui/pagination.tsx`
- Test: `tests/components/pagination.test.tsx` (exists — extend it)

**Interfaces:**
- Consumes: `buildHref` from Task 1.
- Produces: `Pagination({page, pageCount, baseHref, params?})` where `params?: Record<string, string | undefined>` carries the sort/filter state into the page links. Omitting `params` behaves exactly as today, so existing call sites keep working.

This task comes before any sorting so that sorting is never merged in a state where paging silently discards it.

- [ ] **Step 1: Read the existing test**

Read `tests/components/pagination.test.tsx` in full. Its cases must keep passing unchanged.

- [ ] **Step 2: Append the failing case**

Add inside the existing `describe`:

```tsx
  it("carries sort and filter params into the page links", () => {
    render(
      <Pagination
        page={2}
        pageCount={3}
        baseHref="/sales"
        params={{ sort: "date", dir: "desc", q: "" }}
      />,
    );
    const next = screen.getByRole("link", { name: "Next" });
    expect(next).toHaveAttribute("href", "/sales?sort=date&dir=desc&page=3");
    const prev = screen.getByRole("link", { name: "Previous" });
    expect(prev).toHaveAttribute("href", "/sales?sort=date&dir=desc");
  });
```

Note the expectations: the empty `q` is dropped, and page 1 carries no `page` param — matching the component's existing behaviour.

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run tests/components/pagination.test.tsx`
Expected: existing cases PASS; the new case FAILS on the href.

- [ ] **Step 4: Modify the component**

In `src/components/ui/pagination.tsx`, import `buildHref` and replace `hrefFor`:

```tsx
import { buildHref } from "@/lib/table-params";
```

```tsx
  const hrefFor = (targetPage: number) =>
    buildHref(baseHref, {
      ...params,
      // Page 1 is the bare URL, so a shared link is the canonical one.
      page: targetPage === 1 ? undefined : targetPage,
    }) as Route;
```

Add `params` to the props:

```tsx
  params,
}: {
  page: number;
  pageCount: number;
  /** Path without the page query param, e.g. "/sales". */
  baseHref: string;
  /** Sort and filter state to preserve across pages. Empty values are dropped. */
  params?: Record<string, string | number | undefined>;
}) {
```

- [ ] **Step 5: Run test and commit**

Run: `npx vitest run tests/components/pagination.test.tsx` — expected: PASS, all cases.
Run: `npx tsc --noEmit` — expected: clean.

```bash
git add src/components/ui/pagination.tsx tests/components/pagination.test.tsx
git commit -m "feat: preserve sort and filter params across pagination"
```

---

### Task 3: Sortable column headers

**Files:**
- Modify: `src/components/ui/data-table.tsx`
- Test: `tests/components/data-table.test.tsx`

**Interfaces:**
- Consumes: `SortState`, `SortDir`, `buildHref`, `toggleDir` from Task 1.
- Produces: `DataTableColumn<T>` gains optional `sortKey?: string`. `DataTable` gains optional `sort?: SortState`, `basePath?: string`, `params?: Record<string, string | undefined>`. A column without `sortKey` renders exactly as today, so untouched tables are unaffected.

- [ ] **Step 1: Write the failing test**

Create `tests/components/data-table.test.tsx`:

```tsx
// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";

interface Row {
  id: string;
  name: string;
  note: string;
}

const ROWS: Row[] = [
  { id: "1", name: "Scamorza", note: "first" },
  { id: "2", name: "Aged Cheese", note: "second" },
];

const COLUMNS: DataTableColumn<Row>[] = [
  { key: "name", header: "Product", sortKey: "name", render: (r) => r.name },
  { key: "note", header: "Note", render: (r) => r.note },
];

describe("DataTable sorting", () => {
  it("renders a sortable column header as a link", () => {
    render(
      <DataTable
        columns={COLUMNS}
        rows={ROWS}
        getRowKey={(r) => r.id}
        emptyMessage="none"
        sort={{ key: "name", dir: "asc" }}
        basePath="/price-list"
      />,
    );
    expect(screen.getByRole("link", { name: /Product/ })).toHaveAttribute(
      "href",
      "/price-list?sort=name&dir=desc",
    );
  });

  it("leaves a column without a sortKey as plain text", () => {
    render(
      <DataTable
        columns={COLUMNS}
        rows={ROWS}
        getRowKey={(r) => r.id}
        emptyMessage="none"
        sort={{ key: "name", dir: "asc" }}
        basePath="/price-list"
      />,
    );
    expect(screen.queryByRole("link", { name: /Note/ })).toBeNull();
    expect(screen.getByText("Note")).toBeInTheDocument();
  });

  it("marks the active column with aria-sort for assistive technology", () => {
    render(
      <DataTable
        columns={COLUMNS}
        rows={ROWS}
        getRowKey={(r) => r.id}
        emptyMessage="none"
        sort={{ key: "name", dir: "asc" }}
        basePath="/price-list"
      />,
    );
    expect(screen.getByRole("columnheader", { name: /Product/ })).toHaveAttribute(
      "aria-sort",
      "ascending",
    );
    expect(screen.getByRole("columnheader", { name: /Note/ })).not.toHaveAttribute("aria-sort");
  });

  it("renders headers as plain text when the table is not sortable at all", () => {
    render(
      <DataTable columns={COLUMNS} rows={ROWS} getRowKey={(r) => r.id} emptyMessage="none" />,
    );
    expect(screen.queryByRole("link")).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/components/data-table.test.tsx`
Expected: FAIL — `sortKey` is not a valid prop, no links render.

- [ ] **Step 3: Modify the component**

In `src/components/ui/data-table.tsx`, add the imports and extend the interface:

```tsx
import Link from "next/link";
import type { Route } from "next";
import { buildHref, toggleDir, type SortState } from "@/lib/table-params";

export interface DataTableColumn<T> {
  key: string;
  header: string;
  align?: "left" | "right";
  /**
   * Set only when the column can be ordered in the database. Columns computed
   * in JS after the query (e.g. the price-list price columns, which come from
   * a filtered relation) must leave this unset rather than sort by the wrong
   * field.
   */
  sortKey?: string;
  render: (row: T) => React.ReactNode;
}
```

Extend the props and replace the `<th>` body:

```tsx
export function DataTable<T>({
  columns,
  rows,
  getRowKey,
  emptyMessage,
  caption,
  sort,
  basePath,
  params,
}: {
  columns: DataTableColumn<T>[];
  rows: T[];
  getRowKey: (row: T) => string;
  emptyMessage: string;
  caption?: string;
  /** Current ordering. Omit for a non-sortable table. */
  sort?: SortState;
  /** Path the header links point at, e.g. "/price-list". Required for sorting. */
  basePath?: string;
  /** Filter params to preserve when re-sorting. */
  params?: Record<string, string | number | undefined>;
}) {
```

Inside the header map:

```tsx
          {columns.map((col) => {
            const sortable = col.sortKey !== undefined && sort !== undefined && basePath !== undefined;
            const active = sortable && sort.key === col.sortKey;
            // Clicking the active column flips it; any other column starts ascending.
            const nextDir = active ? toggleDir(sort.dir) : "asc";
            return (
              <th
                key={col.key}
                scope="col"
                aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}
                className={`px-3 py-2 font-medium ${col.align === "right" ? "text-right" : "text-left"}`}
              >
                {sortable ? (
                  <Link
                    href={
                      buildHref(basePath, {
                        ...params,
                        sort: col.sortKey,
                        dir: nextDir,
                        // Re-sorting invalidates the current page offset.
                        page: undefined,
                      }) as Route
                    }
                    className="inline-flex items-center gap-1 underline-offset-2 hover:underline"
                  >
                    {col.header}
                    <span aria-hidden="true">{active ? (sort.dir === "asc" ? "↑" : "↓") : "↕"}</span>
                  </Link>
                ) : (
                  col.header
                )}
              </th>
            );
          })}
```

The arrow is `aria-hidden` because `aria-sort` already conveys the state; announcing both is redundant.

- [ ] **Step 4: Run test and full component suite**

Run: `npx vitest run tests/components/` — expected: PASS, including every pre-existing component test.
Run: `npx tsc --noEmit` — expected: clean.

- [ ] **Step 5: Commit**

```bash
git add src/components/ui/data-table.tsx tests/components/data-table.test.tsx
git commit -m "feat: add optional sortable headers to DataTable"
```

---

### Task 4: The filter form

**Files:**
- Create: `src/components/ui/table-filters.tsx`
- Test: `tests/components/table-filters.test.tsx`

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces: `TableFilters({action, fields, values})` where

```ts
type FilterField =
  | { kind: "text"; name: string; label: string; placeholder?: string }
  | { kind: "select"; name: string; label: string; options: { value: string; label: string }[] }
  | { kind: "date"; name: string; label: string };
```

A `<form method="get">` — no client JS, one round trip on submit.

- [ ] **Step 1: Write the failing test**

Create `tests/components/table-filters.test.tsx`:

```tsx
// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { TableFilters, type FilterField } from "@/components/ui/table-filters";

const FIELDS: FilterField[] = [
  { kind: "text", name: "q", label: "Product" },
  {
    kind: "select",
    name: "unit",
    label: "Unit",
    options: [
      { value: "", label: "All" },
      { value: "KG", label: "kg" },
      { value: "PIECE", label: "piece" },
    ],
  },
  { kind: "date", name: "from", label: "From" },
];

describe("TableFilters", () => {
  it("submits by GET so filter state lands in the URL", () => {
    const { container } = render(<TableFilters action="/price-list" fields={FIELDS} values={{}} />);
    const form = container.querySelector("form");
    expect(form).toHaveAttribute("method", "get");
    expect(form).toHaveAttribute("action", "/price-list");
  });

  it("shows the currently applied values so the form reflects the URL", () => {
    render(
      <TableFilters action="/price-list" fields={FIELDS} values={{ q: "cheese", unit: "KG" }} />,
    );
    expect(screen.getByLabelText("Product")).toHaveValue("cheese");
    expect(screen.getByLabelText("Unit")).toHaveValue("KG");
  });

  it("labels every control, so the form is usable without sighted guessing", () => {
    render(<TableFilters action="/price-list" fields={FIELDS} values={{}} />);
    expect(screen.getByLabelText("Product")).toBeInTheDocument();
    expect(screen.getByLabelText("Unit")).toBeInTheDocument();
    expect(screen.getByLabelText("From")).toBeInTheDocument();
  });

  it("offers a clear link back to the unfiltered table when filters are applied", () => {
    render(<TableFilters action="/price-list" fields={FIELDS} values={{ q: "cheese" }} />);
    expect(screen.getByRole("link", { name: /Clear/ })).toHaveAttribute("href", "/price-list");
  });

  it("hides the clear link when nothing is filtered", () => {
    render(<TableFilters action="/price-list" fields={FIELDS} values={{}} />);
    expect(screen.queryByRole("link", { name: /Clear/ })).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/components/table-filters.test.tsx`
Expected: FAIL — cannot resolve `@/components/ui/table-filters`.

- [ ] **Step 3: Write the component**

Create `src/components/ui/table-filters.tsx`:

```tsx
import Link from "next/link";
import type { Route } from "next";

export type FilterField =
  | { kind: "text"; name: string; label: string; placeholder?: string }
  | { kind: "select"; name: string; label: string; options: { value: string; label: string }[] }
  | { kind: "date"; name: string; label: string };

/**
 * A plain GET form: submitting navigates, which puts the filter state in the
 * URL where it is shareable, bookmarkable and survives the back button. No
 * client JS and no per-keystroke requests, which is what the SDD's
 * one-round-trip NFR asks for.
 *
 * Date inputs are native <input type="date">, so they submit yyyy-mm-dd
 * regardless of how the browser chooses to display them.
 */
export function TableFilters({
  action,
  fields,
  values,
}: {
  action: string;
  fields: FilterField[];
  values: Record<string, string | undefined>;
}) {
  const hasActiveFilter = fields.some((f) => {
    const v = values[f.name];
    return v !== undefined && v !== "";
  });

  return (
    <form method="get" action={action} className="flex flex-wrap items-end gap-3 pb-2">
      {fields.map((field) => {
        const id = `filter-${field.name}`;
        const value = values[field.name] ?? "";
        return (
          <div key={field.name} className="flex flex-col gap-1">
            <label htmlFor={id} className="text-xs font-medium text-muted">
              {field.label}
            </label>
            {field.kind === "select" ? (
              <select
                id={id}
                name={field.name}
                defaultValue={value}
                className="rounded border border-border-subtle px-2 py-1 text-sm"
              >
                {field.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : (
              <input
                id={id}
                name={field.name}
                type={field.kind === "date" ? "date" : "text"}
                defaultValue={value}
                placeholder={field.kind === "text" ? field.placeholder : undefined}
                className="rounded border border-border-subtle px-2 py-1 text-sm"
              />
            )}
          </div>
        );
      })}
      <button
        type="submit"
        className="rounded bg-accent px-3 py-1.5 text-sm font-medium text-white hover:bg-accent-hover"
      >
        Apply
      </button>
      {hasActiveFilter && (
        <Link href={action as Route} className="pb-1.5 text-sm text-accent underline">
          Clear
        </Link>
      )}
    </form>
  );
}
```

- [ ] **Step 4: Run test and commit**

Run: `npx vitest run tests/components/table-filters.test.tsx` — expected: PASS, 5 cases.
Run: `npx tsc --noEmit` — expected: clean.

```bash
git add src/components/ui/table-filters.tsx tests/components/table-filters.test.tsx
git commit -m "feat: add GET-form table filters"
```

---

### Task 5: Price List and Customers

**Files:**
- Modify: `src/app/(app)/price-list/page.tsx`
- Modify: `src/app/(app)/customers/page.tsx`

**Interfaces:**
- Consumes: Tasks 1, 3, 4.
- Produces: no exported API change; both pages gain a `searchParams` prop.

These two are grouped because neither is paginated, so both are a pure "add params, add orderBy/where" change.

- [ ] **Step 1: Read the current customers page**

Read `src/app/(app)/customers/page.tsx` in full before editing — this plan does not restate its columns, and its existing structure, RBAC calls and delete button must be preserved exactly.

- [ ] **Step 2: Add params to the Price List page**

In `src/app/(app)/price-list/page.tsx`, change the signature:

```tsx
export default async function PriceListPage({
  searchParams,
}: {
  searchParams: Promise<{ sort?: string; dir?: string; q?: string; unit?: string }>;
}) {
```

After the existing `requirePermission` and `can(...)` calls, add:

```tsx
  const sp = await searchParams;
  const sort = parseSort(sp, PRICE_LIST_SORTS, { key: "name", dir: "asc" });
  const unitFilter = sp.unit === "KG" || sp.unit === "PIECE" ? sp.unit : undefined;
  const nameFilter = sp.q?.trim() || undefined;
```

with these imports and constant added at the top:

```tsx
import { parseSort, buildHref } from "@/lib/table-params";
import { TableFilters, type FilterField } from "@/components/ui/table-filters";

/**
 * Only name and unit are sortable: the two price columns are computed in JS
 * from a filtered `prices` relation, which Prisma cannot order by.
 */
const PRICE_LIST_SORTS = ["name", "unit"] as const;
```

Replace the query:

```tsx
  const products = await prisma.product.findMany({
    where: {
      active: true,
      ...(unitFilter ? { unit: unitFilter } : {}),
      ...(nameFilter ? { name: { contains: nameFilter, mode: "insensitive" as const } } : {}),
    },
    include: { prices: true, _count: { select: { saleLines: true } } },
    orderBy: { [sort.key]: sort.dir },
  });
```

Add `sortKey` to the two sortable columns only — `{ key: "name", header: "Product", sortKey: "name", ... }` and `{ key: "unit", header: "Unit", sortKey: "unit", ... }`. Leave the price and delete columns without `sortKey`.

Render the filter form above the table, and pass sort state to `DataTable`:

```tsx
      <TableFilters
        action="/price-list"
        fields={PRICE_LIST_FILTERS}
        values={{ q: sp.q, unit: sp.unit }}
      />
```

```tsx
        <DataTable
          columns={columns}
          rows={rows}
          getRowKey={(r) => r.id}
          emptyMessage="No products yet."
          caption="Products with their wholesale and retail prices"
          sort={sort}
          basePath="/price-list"
          params={{ q: sp.q, unit: sp.unit }}
        />
```

with:

```tsx
const PRICE_LIST_FILTERS: FilterField[] = [
  { kind: "text", name: "q", label: "Product", placeholder: "Search by name" },
  {
    kind: "select",
    name: "unit",
    label: "Unit",
    options: [
      { value: "", label: "All" },
      { value: "KG", label: "kg" },
      { value: "PIECE", label: "piece" },
    ],
  },
];
```

**Important:** the `EmptyState` currently renders when `rows.length === 0`, which would now also fire when a filter simply matches nothing — and it offers "Add the first product", which is wrong for a filtered empty result. Change that branch so the empty state shows only when no filter is applied; otherwise render the table, whose own `emptyMessage` should read `"No products match these filters."`.

- [ ] **Step 3: Apply the same shape to Customers**

Sortable: `name`, `contactName`, `contactEmail` (all plain `String` columns on `Customer`). Filters: a text `q` matching `name`, and a text `contact` matching `contactName`. Use `contains` with `mode: "insensitive"`, and default ordering `{ key: "name", dir: "asc" }`.

Apply the identical empty-state correction: distinguish "no customers exist" from "no customers match".

- [ ] **Step 4: Verify**

Run: `npx tsc --noEmit` — expected: clean.
Run: `npm run lint` — expected: clean.
Run: `npm test` — expected: no regression.

- [ ] **Step 5: Commit**

```bash
git add "src/app/(app)/price-list/page.tsx" "src/app/(app)/customers/page.tsx"
git commit -m "feat: sort and filter the price list and customer tables"
```

---

### Task 6: Sales

**Files:**
- Modify: `src/app/(app)/sales/page.tsx`

**Interfaces:**
- Consumes: Tasks 1–4.
- Produces: `searchParams` extended from `{page}` to `{page, sort, dir, from, to, customer, type}`.

Sales is the SDD's named case: §2.3 specifies `/api/sales GET, filtri opzionali (data, cliente)`.

- [ ] **Step 1: Read the page in full**

Read `src/app/(app)/sales/page.tsx`. Note its existing `PAGE_SIZE = 25`, its `prisma.$transaction([findMany, count])` pattern, and its columns.

- [ ] **Step 2: Extend the params**

```tsx
const SALES_SORTS = ["saleDate", "netTotal", "customerType"] as const;
```

```tsx
export default async function SalesPage({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string;
    sort?: string;
    dir?: string;
    from?: string;
    to?: string;
    customer?: string;
    type?: string;
  }>;
}) {
```

```tsx
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const sort = parseSort(sp, SALES_SORTS, { key: "saleDate", dir: "desc" });
  const from = parseDateParam(sp.from);
  const to = parseDateParam(sp.to);
  const customerId = sp.customer?.trim() || undefined;
  const customerType =
    sp.type === "WHOLESALE_B2B" || sp.type === "RETAIL_B2C" ? sp.type : undefined;

  const where = {
    ...(from || to
      ? { saleDate: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } }
      : {}),
    ...(customerId ? { customerId } : {}),
    ...(customerType ? { customerType } : {}),
  };
```

Pass `where` to both the `findMany` and the `count` in the existing transaction — **the count must use the same `where`, or the pagination footer will report the unfiltered total.**

Set `orderBy: { [sort.key]: sort.dir }`.

- [ ] **Step 3: Populate the customer dropdown**

The customer filter is a select of real customers, so fetch them alongside:

```tsx
  const customers = await prisma.customer.findMany({
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
```

Build its options as `[{ value: "", label: "All customers" }, ...customers.map(c => ({ value: c.id, label: c.name }))]`.

- [ ] **Step 4: Wire sort, filters and pagination**

Add `sortKey` to the date, total and customer-type columns. **Do not** add `sortKey` to a customer-name column: `customerId` is nullable for every Retail sale, so ordering by the customer relation places nulls unpredictably across databases. Sort by customer type instead, which is never null.

Pass the filter params to both `DataTable` and `Pagination`:

```tsx
          <Pagination
            page={page}
            pageCount={Math.ceil(total / PAGE_SIZE)}
            baseHref="/sales"
            params={{ sort: sp.sort, dir: sp.dir, from: sp.from, to: sp.to, customer: sp.customer, type: sp.type }}
          />
```

- [ ] **Step 5: Verify and commit**

Run: `npx tsc --noEmit`, `npm run lint`, `npm test` — all expected clean.

```bash
git add "src/app/(app)/sales/page.tsx"
git commit -m "feat: sort and filter the sales table"
```

---

### Task 7: Stock

**Files:**
- Modify: `src/app/(app)/stock/page.tsx`

**Interfaces:**
- Consumes: Tasks 1, 3, 4.
- Produces: page gains `searchParams`.

- [ ] **Step 1: Add params, sorting and filters**

```tsx
const STOCK_SORTS = ["name", "quantity"] as const;
```

```tsx
export default async function StockPage({
  searchParams,
}: {
  searchParams: Promise<{ sort?: string; dir?: string; q?: string; unit?: string }>;
}) {
```

```tsx
  const sp = await searchParams;
  const sort = parseSort(sp, STOCK_SORTS, { key: "name", dir: "asc" });
  const unitFilter = sp.unit === "KG" || sp.unit === "PIECE" ? sp.unit : undefined;
  const nameFilter = sp.q?.trim() || undefined;

  // "name" orders through the product relation — the page already did this
  // before sorting was configurable. "quantity" orders on Stock's own column.
  const orderBy =
    sort.key === "name"
      ? { product: { name: sort.dir } }
      : { currentQuantity: sort.dir };

  const rows = await prisma.stock.findMany({
    where: {
      ...(unitFilter ? { unit: unitFilter } : {}),
      ...(nameFilter
        ? { product: { name: { contains: nameFilter, mode: "insensitive" as const } } }
        : {}),
    },
    include: { product: true },
    orderBy,
  });
```

Add `sortKey: "name"` to the Product column and `sortKey: "quantity"` to the Current stock column. Leave the adjust column unsorted. Add the same two filter fields as the price list (`q` text, `unit` select), with `action="/stock"`.

Set the table's `emptyMessage` to `"No products match these filters."` — the page currently says "No products yet.", which becomes wrong under a filter.

- [ ] **Step 2: Verify and commit**

Run: `npx tsc --noEmit`, `npm run lint`, `npm test` — all expected clean.

```bash
git add "src/app/(app)/stock/page.tsx"
git commit -m "feat: sort and filter the stock table"
```

---

### Task 8: Expenses

**Files:**
- Modify: `src/app/(app)/expenses/page.tsx`

**Interfaces:**
- Consumes: Tasks 1–4.
- Produces: `searchParams` extended from `{page}` to `{page, sort, dir, from, to, type, category}`.

- [ ] **Step 1: Read the page in full**

Read `src/app/(app)/expenses/page.tsx`, noting its `PAGE_SIZE = 25` and existing columns.

- [ ] **Step 2: Add params, sorting and filters**

```tsx
const EXPENSE_SORTS = ["date", "amount", "type"] as const;
```

```tsx
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const sort = parseSort(sp, EXPENSE_SORTS, { key: "date", dir: "desc" });
  const from = parseDateParam(sp.from);
  const to = parseDateParam(sp.to);
  const typeFilter = sp.type === "GENERAL" || sp.type === "SALARY" ? sp.type : undefined;
  const categoryId = sp.category?.trim() || undefined;

  const where = {
    ...(from || to ? { date: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}),
    ...(typeFilter ? { type: typeFilter } : {}),
    ...(categoryId ? { categoryId } : {}),
  };
```

Apply `where` to **both** the `findMany` and the `count`, and `orderBy: { [sort.key]: sort.dir }`.

Fetch active categories for the dropdown:

```tsx
  const categories = await prisma.expenseCategory.findMany({
    where: { active: true },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
```

Filter fields: `from`/`to` dates, a `type` select (All / General expense / Salary), and a `category` select built from `categories`. Add `sortKey` to the date, amount and type columns.

Pass the params to `Pagination` exactly as in Task 6.

- [ ] **Step 3: Verify and commit**

Run: `npx tsc --noEmit`, `npm run lint`, `npm test` — all expected clean.

```bash
git add "src/app/(app)/expenses/page.tsx"
git commit -m "feat: sort and filter the expenses table"
```

---

### Task 9: Integration tests against the real database

**Files:**
- Create: `tests/table-sorting.integration.test.ts`

**Interfaces:**
- Consumes: everything above.
- Produces: proof that ordering and filtering actually reach the database correctly.

The component tests prove headers render links. They cannot prove Prisma orders rows correctly, which is the part that would silently ship wrong.

**Prerequisite:** the database must be running (`npm run db:up`). This suite follows the existing `*.integration.test.ts` convention.

- [ ] **Step 1: Read an existing integration test for the setup convention**

Read `tests/products.integration.test.ts` to copy its create/cleanup pattern — unique names per run, cleanup in `afterAll`.

- [ ] **Step 2: Write the tests**

Create `tests/table-sorting.integration.test.ts` covering:

```ts
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "@/lib/db";
import { parseSort } from "@/lib/table-params";

const SUFFIX = `sortfilter-${Date.now()}`;

describe("product ordering and filtering", () => {
  beforeAll(async () => {
    await prisma.product.createMany({
      data: [
        { name: `zeta-${SUFFIX}`, unit: "KG" },
        { name: `alpha-${SUFFIX}`, unit: "PIECE" },
        { name: `middle-${SUFFIX}`, unit: "KG" },
      ],
    });
  });

  afterAll(async () => {
    await prisma.product.deleteMany({ where: { name: { contains: SUFFIX } } });
  });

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
      where: { name: { contains: `ALPHA-${SUFFIX}`.toLowerCase(), mode: "insensitive" } },
    });
    expect(rows).toHaveLength(1);
  });

  it("survives a hand-edited sort param without reaching Prisma", () => {
    const sort = parseSort({ sort: "'; drop table users; --" }, ["name", "unit"], {
      key: "name",
      dir: "asc",
    });
    expect(sort.key).toBe("name");
  });
});
```

Add an equivalent block for expenses covering the **date range boundary**: an expense exactly on the `from` date and one exactly on the `to` date must both be included, since `gte`/`lte` are inclusive and users expect "1st to 31st" to contain both ends.

- [ ] **Step 3: Run with the database up**

Run: `npm run db:up` then `npx vitest run tests/table-sorting.integration.test.ts`
Expected: PASS.

- [ ] **Step 4: Full suite and commit**

Run: `npm test` — expected: all 30+ files pass with the database running.

```bash
git add tests/table-sorting.integration.test.ts
git commit -m "test: cover table ordering and filtering against the database"
```

---

### Task 10: Manual verification

**Files:** none — this is a verification pass.

- [ ] **Step 1: Start the app**

```bash
npm run db:up && npm run dev
```

Sign in as `admin` / `password123`.

- [ ] **Step 2: Walk each table**

For Price List, Customers, Sales, Stock and Expenses:

1. Click a sortable header — rows reorder, the URL gains `?sort=…&dir=asc`, the arrow points up.
2. Click the same header again — order reverses, `dir=desc`, arrow points down.
3. Apply a filter, press Apply — rows narrow, the URL carries the filter, and the form still shows what you typed.
4. With a filter applied, sort — **both** must hold simultaneously.
5. Press Clear — back to the unfiltered table.
6. Use the browser back button — the previous sort/filter state returns.

- [ ] **Step 3: Check the paginated pages specifically**

On Sales and Expenses (needs >25 rows; add some if the seed has fewer):

1. Sort by amount descending, then go to page 2 — **the sort must persist**, and page 2 must continue the same ordering rather than restarting.
2. Apply a filter that matches fewer than 25 rows — the pagination footer must disappear, not report the unfiltered count.

- [ ] **Step 4: Try to break it**

1. Hand-edit the URL to `?sort=nonsense&dir=sideways` — the page must render in its default order, not error.
2. Hand-edit to `?from=2026-02-31` — the invalid date must be ignored, not crash.
3. Filter for something that matches nothing — the table must say no rows match, and must **not** offer "Add the first product".

- [ ] **Step 5: Confirm the budget held**

```bash
npm run build
```

Then measure `/price-list` as `README.md` describes. First-load JS must be unchanged from the recorded ~170 KB: this plan adds no client components. If it grew, something became `"use client"` by accident.

---

## Self-Review

**Requirement coverage:**

| Requirement | Task |
|---|---|
| Sorting asc/desc — Price List | 5 (name, unit) |
| Sorting asc/desc — Customers | 5 (name, contact name, contact email) |
| Sorting asc/desc — Sales | 6 (date, total, customer type) |
| Sorting asc/desc — Stock | 7 (product name, quantity) |
| Sorting asc/desc — Expenses | 8 (date, amount, type) |
| Column filters — all five | 5, 6, 7, 8 |
| Sorting correct across pagination | 2, 6, 8 |
| No JS added to the 3G budget | 3, 4 (server components), verified in 10 |

**Gaps, stated rather than hidden:**

1. **Price List price columns are not sortable.** `wholesaleMinor`/`retailMinor` are computed in JS from a filtered `prices` relation; Prisma cannot order by them. Sorting them would require either denormalising prices onto `Product` or sorting in JS after loading every product — the latter breaks the moment the list is paginated. Deliberately omitted, and the header simply is not a link.
2. **The Expenses `detail` column is not sortable** for the same reason: it composes `description` or `employeeName + periodRef` depending on `type`, across three nullable fields.
3. **Sales cannot sort by customer name.** `customerId` is null for all Retail sales, and null ordering through a relation is not portable. Customer *type* sorts instead, and customer *name* filters.
4. **Enum sorting follows Postgres declaration order, not alphabetical** (KG before PIECE, GENERAL before SALARY). Stable and predictable, but worth stating so it is not filed as a bug.
5. **Text filters use `contains`, not full-text search.** "cheese" matches "Aged Cheese"; it will not match a typo. Postgres full-text would need a schema change.
6. **Filtering happens per page, not globally.** There is no cross-table search.
7. **`parseSort`'s fallback logic in Task 1 Step 3 is fiddly** and Step 4 explicitly permits simplifying it as long as the tests still pass. The tests, not the sample implementation, are the contract.
8. **No index backs the new sorts on `netTotal`, `amount`, or `currentQuantity`.** Indexes exist for `Sale.saleDate`, `Sale.customerId`, `Expense.date`, `Expense.categoryId` and `Customer.name` — the default orderings and the most common filters. At this data volume (an NGO with tens of products and a handful of daily sales) a sequential scan is irrelevant; if the sales table ever grows into six figures, add an index on the columns people actually sort by rather than pre-emptively.

**Type consistency:** `SortState`/`SortDir` are defined in Task 1 and consumed by Tasks 2, 3, 5–8. `FilterField` is defined in Task 4 and consumed by Tasks 5–8. `DataTableColumn.sortKey` is added in Task 3 and used from Task 5 onward. `Pagination`'s new `params` prop (Task 2) is used in Tasks 6 and 8.

**Placeholder scan:** Tasks 5, 7 and 8 describe changes to files whose full contents this plan does not restate, and each begins with a step directing the implementer to read the file first. That is deliberate — restating 100+ lines of unchanged column definitions would invite copy-paste drift. Every *new* value (sort allowlists, filter fields, where clauses, orderBy) is given literally.
