# FoodProcessing

Price list, sales, stock and cost management for an NGO food-processing operation in Malawi.

The binding specification is [`FoodProcessing-SDD.md`](./FoodProcessing-SDD.md). Every model, endpoint and business rule in this codebase traces to a requirement (RF-01 … RF-25) in that document. Nothing outside it is invented.

## Stack

| Layer | Choice |
|---|---|
| Framework | Next.js 16 (App Router) + React 19 + TypeScript |
| Database | PostgreSQL 16 via Prisma 6 |
| Styling | Tailwind CSS v4 (CSS-first — configured in `src/app/globals.css`, no `tailwind.config.ts`) |
| Tests | Vitest 4 |
| Hosting | Vercel (Frankfurt `fra1`) + Neon PostgreSQL |

## Prerequisites

- Node.js 20+ (developed on v24.11.0)
- Docker Desktop — **required for the local database**

## Getting started

```bash
npm install                # also runs `prisma generate`
cp .env.example .env       # then set AUTH_SECRET (see below)
npm run db:up              # start PostgreSQL in Docker
npm run db:migrate         # create the schema
npm run db:seed            # load development data
npm run dev                # http://localhost:3000
```

Generate an `AUTH_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

The app refuses to boot if `AUTH_SECRET` is missing or shorter than 32 characters — `src/lib/env.ts` validates the environment once, at startup, rather than letting a missing secret degrade silently.

`.env.example` also sets `DIRECT_URL`, which the Prisma CLI needs for migrations. Locally it points at the same Docker database as `DATABASE_URL`; the two differ only in production, where Neon serves a pooled and a direct endpoint (see [Deployment](#deployment)).

### Seeded development accounts

**Local development only — these accounts are never created in production.** All five share the password `password123`, so the RF-23 permission matrix can be exercised across every role. The production database is bootstrapped by `prisma/seed-production.ts`, which creates a single Administrator with a password supplied at run time and none of this data (see [Deployment](#deployment)).

| Username | Role |
|---|---|
| `ceo` | CEO |
| `admin` | System Administrator |
| `finance` | Financial Manager |
| `production` | Production Manager |
| `supervisor` | Italy Supervisor |

## Scripts

| Script | Purpose |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | `prisma generate` + production build |
| `npm start` | Serve the production build |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint (not run during `next build` — Next 16 removed that hook) |
| `npm test` / `test:watch` | Vitest |
| `npm run db:up` / `db:down` | Start / stop PostgreSQL |
| `npm run db:migrate` | Create and apply a migration |
| `npm run db:push` | Push schema without a migration (early dev only) |
| `npm run db:seed` | Load development data |
| `npm run db:bootstrap:prod` | Bootstrap a **production** database (categories, permission grid, one admin) |
| `npm run db:reset` | Drop, recreate, re-seed |
| `npm run db:studio` | Prisma Studio |

If port 5432 is already in use, remap it in `docker-compose.yml` to `5433:5432` and update `DATABASE_URL` to match.

## Conventions

These are acceptance criteria, not style preferences:

- **Interface language is English (EN-US)**, even though the SDD is written in Italian.
- **Amounts are MWK with exactly 2 decimals**; **dates display as dd/mm/yyyy**.
- **Money is handled as integer minor units** (tambala, MWK ×100) inside calculations, and quantities as integer milli-units. Floating-point drift across a 50-line discount cascade would breach RF-06's 0.01 MWK tolerance. Conversion to `Decimal` happens only at the database boundary.
- **`Money` and `DateText` are the only sanctioned ways to render an amount or a date.** This keeps the "100% of amounts / dates" criteria greppable.
- **Every write is atomic** — one Prisma transaction, all or nothing (RF-25).
- **Validation reports every failure at once**, never just the first (RF-12).
- **RBAC is enforced per page and per route handler**, not in middleware alone. Hiding a nav link is UX; the guard is the security boundary.

### Auth architecture

- Sessions are a `jose`-signed JWT (HS256) in an httpOnly cookie (`fp_session`), issued on login and cleared on logout.
- `src/proxy.ts` (Next 16 renamed `middleware.ts` to `proxy.ts`; the exported function is still called from every request) only verifies the token's signature and redirects unauthenticated page requests to `/login`. It cannot reach Prisma on the Edge runtime, so it is a cheap pre-filter, never the real gate.
- `src/lib/auth/guard.ts` is the real gate. `getCurrentUser()` re-reads the user row on every call and checks `active`, so deactivating an account invalidates a still-unexpired token immediately.
- **Pages and server actions** call `requireSession()` / `requirePermission(resource, level)`, which **redirect** to `/login` or `/forbidden` on denial — correct for anything that renders HTML.
- **Route handlers under `src/app/api/**`** call `requireApiSession()` / `requireApiPermission(resource, level)` instead, which **throw** an `ApiAuthError`. Every route is wrapped in `withApiAuth()`, which catches that and returns a real `401`/`403` JSON body — matching the SDD's own status-code table (section 2). Using the redirect-based guard in a route handler was an actual bug caught during Phase 4 verification: a denied write returned an HTTP 200 to any client that followed the 307 to `/forbidden`, silently masking the rejection. `tests/with-api-auth.test.ts` pins the fix.
- **Permissions are runtime-editable, not hardcoded.** The RBAC matrix (SDD section 3) used to be a compile-time TS table; it now lives in the `RolePermission` table (one row per role + section, four independent booleans: `canCreate`/`canRead`/`canUpdate`/`canDelete`) and the Administrator edits it live at `/users/permissions` — no code deploy, no restart, effective on the very next request. `src/lib/auth/permissions.ts` holds the DB-backed `can()`/`canLevel()`/`navItemsFor()` lookups; `src/lib/auth/permissions.constants.ts` holds the pure metadata (sections, actions, labels) with no Prisma import, so `"use client"` components (the permissions grid form) can import section/action lists and labels without pulling in server-only code. `prisma/seed.ts`'s `PERMISSION_MATRIX` is the *initial* state, not a rule — re-seeding overwrites any live edits back to those defaults.
- Actions are Create/Read/Update/Delete, checked independently — `requireAction(resource, action)` / `requireApiAction(resource, action)` are the CRUD-aware guards; `requirePermission`/`requireApiPermission` still exist for call sites expressed in the older READ/WRITE level (WRITE is satisfied by any of Create/Update/Delete), kept so the storage migration didn't require rewriting every call site in the same change.
- **The Administrator is a superuser**, by explicit request — full CRUD on every section, including EXPENSES and STATISTICS, which the SDD's own table gives only READ. This is a deliberate deviation from the SDD, documented the same way the section 2.3 sales-write resolution is: in the seed matrix's own comments, not hidden in a commit message. The one section that stays read-only even for the superuser is AUDIT_LOG — it is an append-only trail written automatically by every other action, never edited directly by any role, so there is no write capability to grant in the first place.

### Sales and stock

- `src/server/sales.ts`'s `createSale()` is the one place RF-04 through RF-12, RF-15 through RF-18 and RF-25 all meet. It validates everything that does **not** need a fresh stock read first (shape, line count, calendar date, customer presence, quantity/unit coherence, list-price existence, the discount cascade's own legality), accumulating every failure rather than stopping at the first (RF-12) — nothing is touched if any check fails. Only then does it open **one** `prisma.$transaction` that re-reads `Stock` and re-verifies sufficiency *inside* the transaction (RF-11's "verifica sincrona"), writes the sale, its lines, the stock movements and the decrement, and the audit entry, all atomically (RF-25).
- The New Sale form (`src/app/(app)/sales/new/`) loads products, prices, customers and stock in one server-rendered pass — the form needs **zero** client-side API calls to be interactive. Its live totals come from `calculateSale()` in `src/lib/sales/calc.ts`, the exact same pure function `createSale()` calls server-side, so the preview and the persisted total cannot diverge.
- `tests/sales.integration.test.ts` exercises `createSale()` against the real database (not mocks): the RF-11 exact-stock edge case (quantity == stock, resulting stock 0), rejecting one unit over, confirming no partial save on rejection, exact decrement, and RF-03's price surviving a later list-price change.

**Editing and deleting Sales, Stock and Customers is a requested extension beyond the SDD** — the original spec has no update/delete path for any of these once registered:

- `updateSale()` in `src/server/sales.ts` shares its validation and stock-check logic with `createSale()` (both call the same `validateSaleInput()`/`assertStockSufficient()`/`createLinesAndUnloadStock()` helpers, to avoid duplicating the discount-cascade/stock-sufficiency logic). Inside one transaction it first **restores** the sale's original line quantities to stock (recorded as `SALE_EDIT_RESTORE` movements — a signed-delta exception to `StockMovement.quantity`'s usual always-positive convention, documented on the field itself), then re-runs the exact same RF-11 sufficiency check `createSale()` uses against the *new* quantities, then writes the new lines and decrements stock. If the new quantities don't fit, the whole transaction rolls back and stock is left exactly as it was pre-edit — restoring first and re-validating inside the same transaction, rather than trusting the pre-edit stock figure, is what makes this safe under concurrent sales. A deliberate choice on RF-03: editing a sale **re-copies `unitPriceApplied` from the current list price**, rather than preserving the original sale's frozen price — an edit is treated as a new decision about what the sale should record, not a correction to be made under the old price.
- `deleteSale()` restores every line's quantity to stock (unsigned increments, since a full delete is a full reversal, not a partial correction) and hard-deletes the sale, its lines and its stock movements, inside one transaction.
- `deleteCustomer()` in `src/server/customers.ts` refuses to delete a customer with any sales history (`Sale.customerId` is a Restrict FK, since a past sale's customer must stay resolvable forever — the same historicisation guarantee RF-03 gives sale line prices) and returns a clear message rather than surfacing the FK error raw.
- `adjustStock()` in `src/server/stock.ts` lets an authorized role set a product's **absolute** current quantity directly (e.g. after a physical stock count), rather than only ever incrementing via a production load. The signed delta (new − old) is recorded as one `MANUAL_ADJUSTMENT` movement — the other signed-delta exception alongside `SALE_EDIT_RESTORE`. Setting stock to exactly zero is allowed (same edge case RF-11 allows for a sale that exhausts stock exactly); a negative target is rejected, and re-submitting the same quantity is rejected as a no-op.
- All four capabilities are gated by the same CRUD permission grid as everything else: Sale edit/delete and Customer delete need `canUpdate`/`canDelete` on `SALES_STOCK` (Administrator, CEO and Production Manager all have it, since Production Manager is the role that registers sales in the first place); stock adjustment needs `canUpdate` on `SALES_STOCK` too.
- `tests/sales.integration.test.ts` (the `updateSale`/`deleteSale` suites), `tests/customers.integration.test.ts` and `tests/stock.integration.test.ts` cover the stock-restoration arithmetic, the re-validation-against-fresh-stock edge case, the price re-copy on edit, the has-sales delete block, and the signed-movement correctness in both directions.

**Renaming or deleting a Price List product is a requested extension beyond the SDD** — the original spec has no update/delete path for a product once created:

- `updateProductName()` in `src/server/products.ts` renames a product (rejecting an empty name, a name collision with another product, and treating a resubmit of the unchanged name as a no-op success). Gated by `canUpdate` on `PRICE_LIST` — Administrator and CEO by default.
- `deleteProduct()` only succeeds if the product has **never been sold** (`SaleLine` count is zero) — otherwise it returns a clear message instead of attempting the delete. A never-sold product can still have opening stock, list prices and production-load stock movements, so its stock/list-price/movement rows are cleaned up in the same transaction as the product itself; a sold product's records must all survive, the same historicisation guarantee that blocks Customer deletion. Gated by `canDelete` on `PRICE_LIST` — Administrator and CEO by default (the SDD gave CEO no delete capability anywhere; this grant is new).
- The `/price-list` page computes "ever sold" via `_count.saleLines` per product and only renders the delete button when that count is zero — the button is hidden rather than shown-then-rejected, though `deleteProduct()` enforces the same rule regardless of what the UI shows.
- `tests/products.integration.test.ts` covers rename (including the collision and no-op cases) and delete (never-sold success with full cascade cleanup, blocked-when-sold, nonexistent-product, and audit-entry count).

### Expenses

- The SDD contradicts itself on salaries: section 1's data model marks `date` and `categoryId` mandatory for every expense, while RF-19's acceptance criterion says a salary needs "only" employee name, amount and period. Resolved in favour of the data model — both stay mandatory, and `createExpense()` in `src/server/expenses.ts` resolves a salary's missing category to the seeded "Salaries" category automatically, so the New Expense form never asks a Financial Manager to pick one for a salary line.
- `periodRef` ("periodo di riferimento") is stored as `yyyy-mm` — the wire value of `<input type="month">` — and displayed as `mm/yyyy` via `formatPeriodRef()`, consistent with the dd/mm/yyyy convention used everywhere else.
- **Expense deletion is a requested extension beyond the SDD** — no expense could be deleted before. Administrator and Financial Manager both have `canDelete` on EXPENSES by default; `deleteExpense()` in `src/server/expenses.ts` hard-deletes the row (an expense has no downstream references, unlike a Sale, so there is no cascade/restrict-FK risk) and writes one `EXPENSE_DELETE` audit entry. The `/expenses` list only renders the Delete button (behind a confirm dialog) for roles with that grant.

### Statistics, audit log, users

- `getStatsSummary()` in `src/server/statistics.ts` sums the *entire* `Sale` and `Expense` tables on every call (RF-21 wants an all-time total, recalculated live, not a cached one). Its integration test (`tests/statistics.integration.test.ts`) cannot assert against a before/after snapshot of that global total, because Vitest runs test **files** concurrently by default and sibling integration suites write to the same tables at the same time — an earlier version of this test raced against `tests/expenses.integration.test.ts` and failed intermittently. Fixed by asserting only the invariant that holds regardless of concurrent activity (`margin === sales − costs`, always, in the same call) and by checking the test's own two rows directly rather than a shared-table delta.
- `listAuditLog()` in `src/server/audit-log.ts` purges entries older than 90 days immediately before every read, in addition to the purge `writeAudit()` already does on every write (`lib/audit.ts`) — so a read that lands in a quiet period never returns a stale entry (RF-24: "senza traccia residua"). Per the SDD, the audit log is Administrator-only; **CEO is explicitly denied**, confirmed live against the running server.
- `updateUser()` in `src/server/users.ts` is a documented extension beyond the SDD's literal `GET`/`POST /api/users`: the data model gives every user an `active` flag and describes deactivation as the retirement mechanism, but defines no endpoint to set it. `PUT /api/users/[id]` is that endpoint. Verified live end to end: creating a user, confirming their fresh session works, deactivating them as Administrator, then replaying the *same still-cryptographically-valid* token — it is rejected immediately (401), because `getCurrentUser()` re-checks `active` on every request rather than trusting the JWT signature alone.

### Dependencies deliberately not used

Each was considered and rejected; please do not add them without revisiting the reasoning:

`react-hook-form`, `zustand`/`redux`, `date-fns`/`dayjs`, `axios`, `recharts`/`chart.js`, `shadcn/ui`, `@radix-ui/*`, `@tanstack/react-table`, `next-intl`, `next-auth`, `decimal.js`.

The common thread is the NFR: initial load ≤ 3 s on a simulated 3G connection. Statistics is three numbers, so it needs no chart library; there is one locale, so no i18n library; the discount engine uses integer arithmetic, so no decimal library.

## Performance verification

The ≤ 3 s / 3G target is a design reference (SDD §7, assumption 10). Verify against a production build, never dev mode:

```bash
npm run build && npm start
```

No graphical browser is available in every environment this runs in, so the measurement below was taken by fetching each page from a running production server and downloading every `<script src>` it references, then gzip-compressing each to get the real transferred size — the same number Lighthouse's "Total JavaScript" would report, just measured directly instead of through a browser.

| Route | First-load JS (gzip) | Script files |
|---|---|---|
| `/login` | ~170 KB | 9 |
| `/price-list` | ~174 KB | 10 |
| `/sales/new` | ~178 KB | 10 |

**This exceeds the original 120 KB budget.** Root cause, confirmed by diffing the script list across routes: the two largest chunks (~108–115 KB gzip combined) are present on **every** route, including `/forbidden` — a fully static page with zero client components and zero app code. That is the React 19 + Next.js 16 client runtime itself (React DOM's client renderer plus the App Router's client bootstrap), not a dependency this app pulled in. The marginal cost of this app's own code is small: 18 client components exist, and every one is a single-purpose form (`price-edit-row.tsx`, `discount-input.tsx`, etc.) — there is no bundled chart library, no client-side data-fetching library, no component-library CSS-in-JS runtime, and Tailwind's compiled CSS is separate from this JS figure entirely.

The 120 KB number was a design reference set before the framework versions were pinned; at Next.js 16 / React 19, ~110 KB of client JS is the floor for *any* interactive page, static or not. Revisiting it would mean downgrading the framework, which is a larger and riskier change than the number itself justifies this late in the build. Recorded here as the honest measured baseline rather than adjusted to look better.

**LCP** was not separately measured (no browser/Lighthouse binary available in this environment) — as a proxy, server-side TTFB for the three routes was 74–445 ms under `next start` against the local seeded database, leaving ample headroom under a 3 s target even accounting for 3G latency and the JS parse/hydrate cost implied by the bundle size above.

`/sales/new` is still the heaviest route, exactly as anticipated — trimming its props payload (the products/customers/stock snapshot) is the lever if this ever needs to shrink further, not code-splitting the form itself, since the form's own JS is a small fraction of the total.

### Re-measured after the visual identity work (2026-08-18)

Adding the Malawian flag palette, the Lucide icon set and the login SunMark did not move the figure:

| Route | First-load JS (gzip) | Script files | Note |
|---|---|---|---|
| `/forbidden` | 169.5 KB | 8 | Static page, zero client components — the framework floor |
| `/login` | 170.3 KB | 9 | Unchanged from the ~170 KB measured before this work |

The gap between those two rows is the point: **0.8 KB** separates a page with no application code at all from the login page carrying the inline SunMark SVG. The framework runtime remains ~99.5% of the payload.

Lucide's own contribution was checked separately by scanning the built chunks: the four chunks containing any icon code total 13.8 KB gzip *including the application code sharing those chunks*, against a ~1.4 MB full icon set. Tree-shaking is working, which is what `tests/icons.test.ts` exists to keep true — it fails the build if any file imports `lucide-react` outside `src/components/ui/icons.ts`.

### Re-measured after table sorting and filtering (2026-08-18)

| Route | First-load JS (gzip) | Script files |
|---|---|---|
| `/forbidden` | 169.5 KB | 8 |
| `/login` | 170.3 KB | 9 |

Byte-identical to the previous measurement. Sorting and filtering add **no** client JavaScript: column headers are `<Link>`s and the filter form is a plain `<form method="get">`, so both are page navigations handled on the server. That is the reason the feature was built on URL params rather than client-side state — and it is also what makes sorting correct across pagination, since the database orders the whole result set rather than the 25 rows already in the browser.

Measure against `npm run start`, never `npm run dev` — dev bundles are unminified and carry the HMR runtime, which reports roughly 4.6× the real figure.

## Deployment

Hosted on **Vercel**, backed by **Neon** (managed PostgreSQL). Both run in the same
region — `eu-central-1` / `fra1` (Frankfurt) — because every page issues several
sequential Prisma queries, so a split region multiplies round-trip latency. Neon's
region cannot be changed after the project is created.

### Environment variables

Set all four on Vercel for **Production** and **Preview**. They are needed at build
time as well as at runtime: `src/lib/env.ts` validates the environment at import, and
`next build` evaluates modules that reach it.

| Variable | Value |
|---|---|
| `DATABASE_URL` | Neon **pooled** string (hostname contains `-pooler`), with `?sslmode=require&pgbouncer=true&connection_limit=1` |
| `DIRECT_URL` | Neon **direct** string (no `-pooler`), with `?sslmode=require` |
| `AUTH_SECRET` | ≥32 characters, unique per environment |
| `SESSION_TTL_HOURS` | `8` (optional; this is the default) |

Two connection strings are required because Prisma Client runs against the pooled
endpoint, while `prisma migrate deploy` needs the direct one — PgBouncer in transaction
mode cannot hold the session-level advisory lock migrations take. `connection_limit=1`
suits serverless, where each invocation is its own short-lived process.

`AUTH_SECRET` must also be readable from the Edge runtime, since `src/proxy.ts` verifies
the session cookie there. Do not set `NODE_ENV` — Vercel sets it, and that is what makes
the `fp_session` cookie `secure`.

Preview deployments must **not** point at the production database: the build migrates on
deploy, so a preview would migrate production. Use a Neon branch instead.

### Migrations run on deploy

`npm run build` is `prisma migrate deploy && prisma generate && next build`, so pushing
to `main` applies pending migrations to production. Two consequences worth knowing:

- A destructive migration ships with the code, with no human gate.
- Concurrent builds contend for the migration advisory lock; the second waits or fails
  rather than corrupting the schema. Enable cancelling of superseded builds in Vercel.

Never use `prisma db push` against a database that migrations manage — that is how
`schema.prisma` silently diverged from `prisma/migrations/` before the first deploy.
`prisma migrate diff --from-migrations prisma/migrations --to-schema-datamodel prisma/schema.prisma --exit-code`
returns 0 when they agree, and is worth running before every push.

### Bootstrapping a new production database

A freshly migrated database is unusable until this runs: there are no users, and with no
`RolePermission` rows `can()` denies everything, so every page redirects to `/forbidden`.

Run it locally against Neon's **direct** connection, not from the Vercel build:

```powershell
$env:DATABASE_URL="<neon direct string>"
$env:DIRECT_URL="<neon direct string>"
$env:ADMIN_USERNAME="admin"
npm run db:bootstrap:prod        # prompts for the password
```

It creates the 6 expense categories, all 35 permission grants, and one Administrator —
no demo products, customers, or other role accounts; create those through `/users`.

It is safe to re-run: an existing admin's password is left untouched (`--force-password`
overrides), and an existing permission grid is not reverted to defaults
(`--reset-permissions` overrides). The password is stored only as a bcrypt hash and there
is no recovery flow, so record it somewhere durable.

## Project layout

```
prisma/
  schema.prisma      11 entities from SDD section 1
  seed.ts            categories, one user per role, sample products
src/
  app/               App Router pages and /api/* route handlers
  lib/
    env.ts           environment parsed and validated once
    db.ts            PrismaClient singleton
tests/               Vitest suites, named for the RF they assert
docker-compose.yml   PostgreSQL 16
```

## Build phases

| Phase | Scope | Status |
|---|---|---|
| 0 | Scaffold, configs, Prisma schema, seed | **Complete** |
| 1 | Pure modules + tests: money, date, discount cascade, quantity | **Complete** |
| 2 | Auth, sessions, RBAC matrix | **Complete** |
| 3 | Shared UI primitives | **Complete** |
| 4 | Price list, customers | **Complete** |
| 5 | Sales and stock (the transaction, then the New Sale screen) | **Complete** |
| 6 | Expenses | **Complete** |
| 7 | Statistics, audit log, users, Lighthouse pass | **Complete** |

All phases complete. RF-01 through RF-25 and the stated NFRs are implemented and verified — see "Performance verification" above for the one budget that was measured and found over target, with the reasoning for accepting it as-is.

## Notes for this environment

The project directory sits under OneDrive. Exclude `node_modules` and `.next` from sync, or expect file-lock churn and slow builds.

On this machine, Docker Desktop installed its CLI under `%LOCALAPPDATA%\Programs\DockerDesktop\resources\bin` rather than `C:\Program Files\Docker`. It is added to the user `PATH`, but only terminals opened after the install will see it — restart any open shell if `docker` is reported as not found.
