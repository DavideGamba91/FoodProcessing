# Malawian Flag Visual Identity — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the existing FoodProcessing app a Malawian-flag visual identity, without letting brand colour interfere with the status signals the SDD requires.

**Architecture:** Two disjoint colour systems. Brand colours (flag black/red/green) own identity furniture only — sidebar, masthead, login. Status colours stay off-flag (amber/teal, already present as `--color-danger`/`--color-warn`/`--color-accent`) and remain the only colours that carry meaning. A Vitest suite enforces the separation mechanically. Lucide icons are added so status is never signalled by hue alone.

**Tech Stack:** Next.js 16.3.1 · React 19.2.8 · Tailwind **v4** (CSS-first `@theme`, no config file) · TypeScript · Vitest 4 + Testing Library · `lucide-react` (**to be installed** — Task 2)

**Spec:** `C:\Users\gambadv\.claude\plans\project-rules-parallel-bengio.md`, section "Visual design — Malawian flag palette + Lucide". Source requirements: `FoodProcessing-SDD.md`.

---

## THIS PLAN MODIFIES A WORKING APPLICATION

**The app is already built.** 124 source files, 30 test files, 3 Prisma migrations, all 8 API groups, all pages. Do **not** scaffold, do **not** run `create-next-app`, do **not** create files that already exist.

**There is no git repository in this folder.** `git init` is Task 1, and it must complete before any file is modified — otherwise nothing here is recoverable. Every later task ends in a commit.

**The filesystem is case-insensitive (Windows).** `Badge.tsx` and `badge.tsx` are the same file. Always use the existing lowercase-hyphen filenames.

**The folder is OneDrive-synced.** `find` and `ls` under bash may report placeholder files as absent. Verify with PowerShell `Get-ChildItem -Force` before concluding a file does not exist.

### What already exists (read before editing)

| File | Current state |
|---|---|
| `src/app/globals.css` | Tailwind v4 `@theme` block; tokens `--color-background/foreground/surface/border-subtle/muted/accent/danger/warn/success`; `@utility tabular` **already defined — do not duplicate** |
| `src/components/ui/badge.tsx` | `Badge({children, tone})`, tone = `neutral\|success\|danger\|warn`. No icons |
| `src/components/ui/blocking-banner.tsx` | `BlockingBanner({title, reason, variant})`, variant = `error\|warning\|info`. `reason` already required |
| `src/components/layout/side-nav.tsx` | **async** server component; `await navItemsFor(role)`; renders `<Link>` per item |
| `src/components/layout/app-shell.tsx` | Sidebar `aside` + header + `main`; composes `SideNav` and `UserMenu` |
| `src/lib/auth/permissions.constants.ts` | `NavItem { href, label, resource }` and `NAV_ITEMS` (8 entries) |
| `tests/components/blocking-banner.test.tsx` | Existing test — must keep passing |

### Existing tokens this plan reuses rather than replaces

`--color-accent: #0f766e` is already the teal proposed for "ok". `--color-warn: #b45309` is already the proposed block amber. **Do not introduce parallel `--status-*` tokens that duplicate these.** The plan adds only what is missing: the brand tokens.

## Global Constraints

- **All UI text in English (EN-US)** — 100% of interface strings.
- **Amounts in MWK with exactly 2 decimals**; **dates dd/mm/yyyy**.
- **Initial load ≤ 3 s on simulated 3G**; first-load JS **≤ 120 KB gzipped**.
- **Brand colours never carry meaning.** Status is signalled by the off-flag ramp, and always by **icon + text as well as hue** — never hue alone.
- **Every blocked operation states its reason** (SDD §3).
- **WCAG AA**: 4.5:1 body text, 3:1 large text and UI boundaries.
- No component library, no chart library, no icon font, no web fonts, no images.
- Tailwind v4: tokens are declared in `@theme` as `--color-<name>` and consumed as utilities (`bg-<name>`, `text-<name>`). There is no `tailwind.config.ts`.

---

## File Structure

| File | Action | Responsibility |
|---|---|---|
| `.gitignore` | verify | Must exclude `node_modules`, `.next`, `.env` |
| `src/app/globals.css` | **modify** | Add brand tokens to the existing `@theme` block |
| `src/components/ui/icons.ts` | create | Only file permitted to import `lucide-react` |
| `src/components/brand/sun-mark.tsx` | create | Rising-sun arc, inline SVG, login only |
| `src/components/ui/badge.tsx` | **modify** | Add optional icon per tone |
| `src/components/ui/blocking-banner.tsx` | **modify** | Add icon; add optional `details` list (RF-12) |
| `src/lib/auth/permissions.constants.ts` | **modify** | Add `icon` field to `NavItem` and `NAV_ITEMS` |
| `src/components/layout/side-nav.tsx` | **modify** | Render icons; active-item styling |
| `src/components/layout/app-shell.tsx` | **modify** | Black sidebar, red masthead rule |
| `src/app/(auth)/login/page.tsx` | **modify** | Place `SunMark` |
| `tests/palette.test.ts` | create | Brand/status separation |
| `tests/icons.test.ts` | create | Barrel-import guard |
| `tests/components/badge.test.tsx` | create | Status never by colour alone |
| `tests/components/blocking-banner.test.tsx` | **modify** | Extend for `details` |

---

### Task 1: Initialise git

**Files:**
- Verify: `.gitignore`

**Interfaces:**
- Consumes: nothing.
- Produces: a git repository with a baseline commit. Every later task depends on this for recoverability.

- [ ] **Step 1: Confirm the working tree is the app, not an empty folder**

Run: `npm test`

Expected: the existing 30 test files run. Record the pass/fail count — this is the baseline. If suites fail for environment reasons (no database for the `*.integration.test.ts` files), note which, and treat only the non-integration results as the baseline. Do not fix pre-existing failures in this plan; they are out of scope.

- [ ] **Step 2: Verify `.gitignore` before creating a repo**

Read `.gitignore`. It must contain `node_modules`, `.next`, and `.env`. If any is missing, add it. Committing `node_modules` from a OneDrive folder will produce an enormous, broken first commit.

- [ ] **Step 3: Initialise and make the baseline commit**

```bash
git init
git add -A
git status --short | head -20
```

Inspect the output. If it lists anything under `node_modules/` or `.next/`, stop and fix `.gitignore` before committing.

```bash
git commit -m "chore: baseline commit of existing application"
```

- [ ] **Step 4: Confirm the baseline**

Run: `git log --oneline` and `git status`
Expected: one commit; clean working tree.

---

### Task 2: Brand colour tokens

**Files:**
- Modify: `src/app/globals.css`
- Test: `tests/palette.test.ts`

**Interfaces:**
- Consumes: the existing `@theme` block.
- Produces: `--color-brand-black`, `--color-brand-red`, `--color-brand-green`, `--color-brand-sun-from`, `--color-brand-sun-to`. Tailwind v4 turns these into `bg-brand-black`, `text-brand-red`, etc. Later tasks use those utility names.

- [ ] **Step 1: Write the failing test**

Create `tests/palette.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const css = readFileSync(resolve(__dirname, "../src/app/globals.css"), "utf8");

const BRAND = [
  "--color-brand-black",
  "--color-brand-red",
  "--color-brand-green",
  "--color-brand-sun-from",
  "--color-brand-sun-to",
];

/** Status tokens already present in the theme; brand must not collide with them. */
const STATUS = ["--color-danger", "--color-warn", "--color-success", "--color-accent"];

function valueOf(token: string): string {
  const match = css.match(new RegExp(`${token}\\s*:\\s*([^;]+);`));
  if (!match) throw new Error(`token ${token} not defined in globals.css`);
  return match[1].trim().toLowerCase();
}

describe("brand palette", () => {
  it("defines every brand token", () => {
    for (const token of BRAND) expect(() => valueOf(token)).not.toThrow();
  });

  it("shares no colour value with the status ramp", () => {
    const brandValues = BRAND.map(valueOf);
    const statusValues = STATUS.map(valueOf);
    expect(brandValues.filter((v) => statusValues.includes(v))).toEqual([]);
  });

  it("keeps the single tabular utility the money columns rely on", () => {
    const occurrences = css.match(/@utility tabular/g) ?? [];
    expect(occurrences).toHaveLength(1);
  });
});
```

The third assertion guards against duplicating the `@utility tabular` block that already exists at the bottom of the file.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/palette.test.ts`
Expected: FAIL — `token --color-brand-black not defined in globals.css`.

- [ ] **Step 3: Add the brand tokens**

In `src/app/globals.css`, inside the existing `@theme { … }` block, after the `--color-success-surface` line and before `--font-sans`, insert:

```css
  /*
   * Malawian flag — identity only, never status.
   *
   * The status ramp above (danger/warn/success/accent) is the only place
   * colour carries meaning. Keeping brand and status disjoint matters here
   * because this app blocks operations constantly by design (RF-11 stock,
   * RF-12 missing fields, RF-18 unit mismatch), and red/green is also the
   * most common colour-vision axis. Enforced by tests/palette.test.ts.
   *
   * Contrast: white on brand-green measures ~3.1:1 — valid for large text
   * and UI boundaries, NOT for body copy. Nav labels using it must stay
   * >=16px semibold.
   */
  --color-brand-black: #0f0f0f;
  --color-brand-red: #ce1126;
  --color-brand-green: #2f8f31;
  --color-brand-sun-from: #e8462f;
  --color-brand-sun-to: #f5a623;
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/palette.test.ts`
Expected: PASS, 3 tests.

- [ ] **Step 5: Verify contrast and record the measurements**

Measure each pairing with a contrast checker (WebAIM or Chrome DevTools' colour picker). Append the measured ratios to the comment block written in Step 3.

| Foreground | Background | Required |
|---|---|---|
| `#ffffff` | `--color-brand-green #2f8f31` | 3:1 (large text/UI only) |
| `#ffffff` | `--color-brand-black #0f0f0f` | 4.5:1 |
| `#ffffff` | `--color-brand-red #ce1126` | 4.5:1 |

`#2f8f31` is chosen over the flag's lighter `#339e35` to gain contrast headroom. If white-on-green still measures below 3:1, darken further — keep the colour, move the value.

- [ ] **Step 6: Commit**

```bash
git add src/app/globals.css tests/palette.test.ts
git commit -m "feat: add Malawian flag brand tokens with status-separation test"
```

---

### Task 3: Lucide icon allowlist

**Files:**
- Create: `src/components/ui/icons.ts`
- Test: `tests/icons.test.ts`
- Modify: `package.json` (adds `lucide-react`)

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces: `IconPriceList`, `IconCustomers`, `IconSales`, `IconStock`, `IconExpenses`, `IconStatistics`, `IconAuditLog`, `IconUsers`, `IconBlock`, `IconWarn`, `IconSuccess`, `IconInfo`. Every consumer imports from `@/components/ui/icons`, never from `lucide-react`.

- [ ] **Step 1: Install the dependency**

```bash
npm install lucide-react
```

- [ ] **Step 2: Write the failing test**

`import { X } from "lucide-react"` pulls the barrel file. Under some bundler configurations that defeats tree-shaking and drags in the full ~1.4 MB icon set, against a 120 KB budget. This test makes that impossible to introduce by accident.

Create `tests/icons.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { resolve, join } from "node:path";

const SRC = resolve(__dirname, "../src");
const ALLOWED = resolve(SRC, "components/ui/icons.ts");

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

describe("lucide-react imports", () => {
  it("appear only in the icons allowlist", () => {
    const offenders = walk(SRC)
      .filter((f) => /\.(ts|tsx)$/.test(f))
      .filter((f) => resolve(f) !== ALLOWED)
      .filter((f) => readFileSync(f, "utf8").includes("lucide-react"));
    expect(offenders).toEqual([]);
  });

  it("exports every icon the navigation and status system needs", async () => {
    const icons = await import("@/components/ui/icons");
    const required = [
      "IconPriceList", "IconCustomers", "IconSales", "IconStock",
      "IconExpenses", "IconStatistics", "IconAuditLog", "IconUsers",
      "IconBlock", "IconWarn", "IconSuccess", "IconInfo",
    ];
    for (const name of required) expect(icons).toHaveProperty(name);
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run tests/icons.test.ts`
Expected: FAIL — cannot resolve `@/components/ui/icons`.

- [ ] **Step 4: Write the allowlist**

Create `src/components/ui/icons.ts`:

```ts
/**
 * The ONLY file permitted to import from "lucide-react".
 *
 * Importing the barrel elsewhere risks pulling the full ~1.4MB icon set when
 * tree-shaking fails, against a 120KB first-load budget (SDD NFR: <=3s on
 * simulated 3G). Enforced by tests/icons.test.ts.
 *
 * Names are semantic, not visual: swapping the underlying glyph should not
 * require touching every consumer.
 */
export {
  Tags as IconPriceList,
  Users as IconCustomers,
  ShoppingCart as IconSales,
  Package as IconStock,
  Receipt as IconExpenses,
  TrendingUp as IconStatistics,
  ScrollText as IconAuditLog,
  UserCog as IconUsers,
  AlertTriangle as IconBlock,
  AlertCircle as IconWarn,
  CheckCircle2 as IconSuccess,
  Info as IconInfo,
} from "lucide-react";
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run tests/icons.test.ts`
Expected: PASS, 2 tests.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json src/components/ui/icons.ts tests/icons.test.ts
git commit -m "feat: add Lucide icon allowlist with barrel-import guard"
```

---

### Task 4: Badge conveys status by icon and text, not colour alone

**Files:**
- Modify: `src/components/ui/badge.tsx`
- Test: `tests/components/badge.test.tsx`

**Interfaces:**
- Consumes: `IconSuccess`, `IconBlock`, `IconWarn` from `@/components/ui/icons`.
- Produces: `Badge({children, tone})` with the **unchanged** signature — `tone` remains `"neutral" | "success" | "danger" | "warn"`, still optional, still defaulting to `"neutral"`. Existing call sites must keep working untouched.

- [ ] **Step 1: Write the failing test**

Create `tests/components/badge.test.tsx`:

```tsx
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Badge } from "@/components/ui/badge";

describe("Badge", () => {
  it("renders its text so status never depends on colour alone", () => {
    render(<Badge tone="danger">Inactive</Badge>);
    expect(screen.getByText("Inactive")).toBeInTheDocument();
  });

  it("pairs meaningful tones with an icon, hidden from screen readers", () => {
    const { container } = render(<Badge tone="danger">Inactive</Badge>);
    const svg = container.querySelector("svg");
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute("aria-hidden", "true");
  });

  it("leaves the neutral tone iconless, since it signals nothing", () => {
    const { container } = render(<Badge>Wholesale</Badge>);
    expect(container.querySelector("svg")).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/components/badge.test.tsx`
Expected: FAIL on the second assertion — no `svg` is rendered.

- [ ] **Step 3: Add icons to the existing component**

Replace the contents of `src/components/ui/badge.tsx`:

```tsx
import { IconSuccess, IconBlock, IconWarn } from "@/components/ui/icons";

type BadgeTone = "neutral" | "success" | "danger" | "warn";

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: "bg-surface text-muted border-border-subtle",
  success: "bg-success-surface text-success border-transparent",
  danger: "bg-danger-surface text-danger border-danger-border",
  warn: "bg-warn-surface text-warn border-warn-border",
};

/**
 * Meaningful tones carry an icon as well as a colour, so status survives
 * greyscale printing and colour-vision differences. Neutral is unstyled
 * signal — a plain label — so it gets none.
 *
 * The icon is aria-hidden: the adjacent text already carries the meaning,
 * and announcing both is redundant for screen-reader users.
 */
const TONE_ICONS: Record<BadgeTone, typeof IconSuccess | null> = {
  neutral: null,
  success: IconSuccess,
  danger: IconBlock,
  warn: IconWarn,
};

/** Status pills — e.g. active/inactive, customer type. */
export function Badge({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: BadgeTone;
}) {
  const Icon = TONE_ICONS[tone];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-medium ${TONE_CLASSES[tone]}`}
    >
      {Icon && <Icon size={12} aria-hidden="true" />}
      {children}
    </span>
  );
}
```

- [ ] **Step 4: Run the new test and the full suite**

Run: `npx vitest run tests/components/badge.test.tsx`
Expected: PASS, 3 tests.

Run: `npm test`
Expected: no regression against the Task 1 baseline. `Badge` is used across several pages; its signature is unchanged, so all existing call sites must still pass.

- [ ] **Step 5: Commit**

```bash
git add src/components/ui/badge.tsx tests/components/badge.test.tsx
git commit -m "feat: pair Badge tones with icons so status is not colour-only"
```

---

### Task 5: BlockingBanner gains an icon and a multi-error list

**Files:**
- Modify: `src/components/ui/blocking-banner.tsx`
- Modify: `tests/components/blocking-banner.test.tsx`

**Interfaces:**
- Consumes: `IconBlock`, `IconWarn`, `IconInfo` from `@/components/ui/icons`.
- Produces: `BlockingBanner({title, reason, variant, details})`. `title` and `reason` stay **required**; `details?: string[]` is new and optional, so every existing call site keeps working.

- [ ] **Step 1: Read the existing test first**

Read `tests/components/blocking-banner.test.tsx` in full. It must keep passing unchanged — you are appending cases, not rewriting the file.

- [ ] **Step 2: Append the failing cases**

Add to `tests/components/blocking-banner.test.tsx`, inside the existing top-level `describe`:

```tsx
  it("shows an icon alongside the text, hidden from screen readers", () => {
    const { container } = render(
      <BlockingBanner title="Sale rejected" reason="Insufficient stock for Scamorza." />,
    );
    const svg = container.querySelector("svg");
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute("aria-hidden", "true");
  });

  it("lists every problem at once, as RF-12 requires", () => {
    render(
      <BlockingBanner
        title="The sale could not be saved"
        reason="Fix the problems below and try again."
        details={[
          "Customer is required.",
          "Sale date is required.",
          "Line 2: quantity is required.",
        ]}
      />,
    );
    expect(screen.getByText("Customer is required.")).toBeInTheDocument();
    expect(screen.getByText("Sale date is required.")).toBeInTheDocument();
    expect(screen.getByText("Line 2: quantity is required.")).toBeInTheDocument();
  });
```

If the existing file does not already import `render` and `screen` from `@testing-library/react`, add them to its import list.

- [ ] **Step 3: Run test to verify the new cases fail**

Run: `npx vitest run tests/components/blocking-banner.test.tsx`
Expected: the pre-existing cases PASS; the two new cases FAIL (no `svg`; `details` not rendered).

- [ ] **Step 4: Extend the component**

Replace the contents of `src/components/ui/blocking-banner.tsx`:

```tsx
import { IconBlock, IconWarn, IconInfo } from "@/components/ui/icons";

type BlockingVariant = "error" | "warning" | "info";

const VARIANT_CLASSES: Record<BlockingVariant, string> = {
  error: "border-danger-border bg-danger-surface text-danger",
  warning: "border-warn-border bg-warn-surface text-warn",
  info: "border-border-subtle bg-surface text-foreground",
};

const VARIANT_ICONS: Record<BlockingVariant, typeof IconBlock> = {
  error: IconBlock,
  warning: IconWarn,
  info: IconInfo,
};

/**
 * SDD section 3, "messaggistica di blocco": every blocked operation
 * (insufficient stock, missing data, invalid discount, unit mismatch) must
 * show a clear reason. `reason` is required, not optional — a blocking
 * banner with no explanation cannot be constructed, which is the whole
 * point of the SDD requirement.
 *
 * `details` carries the full list of problems in one render, which is what
 * RF-12 demands: all missing fields reported together, never just the first.
 *
 * The icon is aria-hidden; role="alert" plus the text already convey this
 * to assistive technology.
 */
export function BlockingBanner({
  title,
  reason,
  variant = "error",
  details,
}: {
  title: string;
  reason: string;
  variant?: BlockingVariant;
  details?: string[];
}) {
  const Icon = VARIANT_ICONS[variant];
  return (
    <div role="alert" className={`flex gap-3 rounded border p-4 text-sm ${VARIANT_CLASSES[variant]}`}>
      <Icon size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
      <div>
        <p className="font-medium">{title}</p>
        <p className="mt-1">{reason}</p>
        {details && details.length > 0 && (
          <ul className="mt-2 list-disc pl-5">
            {details.map((detail) => (
              <li key={detail}>{detail}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run tests/components/blocking-banner.test.tsx`
Expected: PASS, all cases including the two pre-existing ones.

- [ ] **Step 6: Commit**

```bash
git add src/components/ui/blocking-banner.tsx tests/components/blocking-banner.test.tsx
git commit -m "feat: add icon and RF-12 details list to BlockingBanner"
```

---

### Task 6: Navigation icons

**Files:**
- Modify: `src/lib/auth/permissions.constants.ts`
- Modify: `src/components/layout/side-nav.tsx`
- Test: `tests/permissions.test.ts` (existing — must keep passing)

**Interfaces:**
- Consumes: the icon exports from Task 3.
- Produces: `NavItem` gains `icon: ComponentType<{ size?: number; className?: string }>`. `NAV_ITEMS` order and hrefs are **unchanged**; `navItemsFor(role)` needs no modification because it filters `NAV_ITEMS` without inspecting fields.

- [ ] **Step 1: Read the existing permissions test**

Read `tests/permissions.test.ts`. It asserts RF-23 across all roles and resources. Adding a field to `NavItem` must not break it — if any assertion deep-equals a `NAV_ITEMS` entry, it will, and that assertion needs updating to compare `href`/`label`/`resource` rather than the whole object.

- [ ] **Step 2: Add the icon field to the type and the table**

In `src/lib/auth/permissions.constants.ts`:

Add at the top of the file, with the other imports:

```ts
import type { ComponentType } from "react";
import {
  IconPriceList,
  IconCustomers,
  IconSales,
  IconStock,
  IconExpenses,
  IconStatistics,
  IconAuditLog,
  IconUsers,
} from "@/components/ui/icons";
```

Extend the interface:

```ts
export interface NavItem {
  href: string;
  label: string;
  resource: Resource;
  icon: ComponentType<{ size?: number; className?: string }>;
}
```

Replace the `NAV_ITEMS` array, preserving order and hrefs exactly:

```ts
export const NAV_ITEMS: NavItem[] = [
  { href: "/price-list", label: "Price List", resource: "PRICE_LIST", icon: IconPriceList },
  { href: "/customers", label: "Customers", resource: "SALES_STOCK", icon: IconCustomers },
  { href: "/sales", label: "Sales", resource: "SALES_STOCK", icon: IconSales },
  { href: "/stock", label: "Stock", resource: "SALES_STOCK", icon: IconStock },
  { href: "/expenses", label: "Expenses", resource: "EXPENSES", icon: IconExpenses },
  { href: "/statistics", label: "Statistics", resource: "STATISTICS", icon: IconStatistics },
  { href: "/audit-log", label: "Audit Log", resource: "AUDIT_LOG", icon: IconAuditLog },
  { href: "/users", label: "Users", resource: "USERS", icon: IconUsers },
];
```

Keep the existing explanatory comment above `NAV_ITEMS` intact.

- [ ] **Step 3: Verify types and the permissions suite**

Run: `npm run typecheck`
Expected: no errors. If `permissions.constants.ts` is imported by server-only code that cannot resolve a React component type, report this as BLOCKED rather than working around it — it would mean the icon belongs in the nav layer, not the constants table.

Run: `npx vitest run tests/permissions.test.ts tests/route-guards.test.ts`
Expected: PASS. If a deep-equality assertion now fails, narrow it to the fields it means to check.

- [ ] **Step 4: Render the icons in SideNav**

Replace the `return` block of `src/components/layout/side-nav.tsx`, keeping the existing file comment and the `navItemsFor` call:

```tsx
  return (
    <nav aria-label="Main navigation" className="flex flex-col gap-1 p-4">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href as Route}
            className="flex items-center gap-3 rounded px-3 py-2 text-sm text-white/80 hover:bg-white/10 hover:text-white"
          >
            <Icon size={16} aria-hidden="true" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
```

The white text is for the black sidebar introduced in Task 7. Between this task and that one the sidebar will look wrong; that is expected and resolves at the end of Task 7.

- [ ] **Step 5: Run the full suite**

Run: `npm test`
Expected: no regression against the Task 1 baseline.

- [ ] **Step 6: Commit**

```bash
git add src/lib/auth/permissions.constants.ts src/components/layout/side-nav.tsx tests/permissions.test.ts
git commit -m "feat: add icons to navigation items"
```

---

### Task 7: Flag chrome — black sidebar, red masthead rule

**Files:**
- Modify: `src/components/layout/app-shell.tsx`

**Interfaces:**
- Consumes: brand tokens from Task 2; the icon-bearing `SideNav` from Task 6.
- Produces: no API change. `AppShell({role, username, children})` keeps its exact signature.

- [ ] **Step 1: Apply the flag chrome**

Replace the `return` block of `src/components/layout/app-shell.tsx`:

```tsx
  return (
    <div className="flex min-h-full flex-1">
      {/*
       * Flag placement: black sidebar, red rule under the masthead. Brand
       * colour is confined to this chrome so it never competes with the
       * status ramp used for blocked operations and figures.
       */}
      <aside className="w-56 bg-brand-black">
        <div className="border-b border-white/15 p-4 text-sm font-semibold text-white">
          FoodProcessing
        </div>
        <SideNav role={role} />
      </aside>
      <div className="flex flex-1 flex-col">
        <header className="flex items-center justify-end border-b-[3px] border-brand-red p-4">
          <UserMenu username={username} role={role} />
        </header>
        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
```

- [ ] **Step 2: Verify the app builds and renders**

Run: `npm run build`
Expected: build succeeds.

Run: `npm run dev`, then open `http://localhost:3000` and log in.

Check by eye: sidebar is black with white legible labels and icons; a 3px red rule sits under the header; page content is unaffected. Stop the server with Ctrl-C.

If login is not reachable because the database is not running, note it and verify the layout on any route that renders `AppShell` — or start the database with `npm run db:up && npm run db:seed`.

- [ ] **Step 3: Run the full suite**

Run: `npm test`
Expected: no regression against the Task 1 baseline.

- [ ] **Step 4: Commit**

```bash
git add src/components/layout/app-shell.tsx
git commit -m "feat: apply flag chrome to app shell"
```

---

### Task 8: SunMark on the login page

**Files:**
- Create: `src/components/brand/sun-mark.tsx`
- Modify: `src/app/(auth)/login/page.tsx`

**Interfaces:**
- Consumes: `--color-brand-sun-from` / `--color-brand-sun-to` from Task 2.
- Produces: `SunMark({size})`, default 64.

- [ ] **Step 1: Read the existing login page**

Read `src/app/(auth)/login/page.tsx` (513 bytes) and `src/app/(auth)/layout.tsx`. You are adding a mark above the existing form, not restructuring the page.

- [ ] **Step 2: Create the component**

Create `src/components/brand/sun-mark.tsx`:

```tsx
/**
 * The rising sun of the Malawian flag, as inline SVG (~400 bytes, no image
 * request). Login page only — the one expressive surface in an app that is
 * otherwise deliberately plain.
 *
 * The gradient id is static because exactly one SunMark renders per page.
 */
export function SunMark({ size = 64 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size / 2}
      viewBox="0 0 64 32"
      role="img"
      aria-label="FoodProcessing"
    >
      <defs>
        <linearGradient id="sun-mark-gradient" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="var(--color-brand-sun-from)" />
          <stop offset="100%" stopColor="var(--color-brand-sun-to)" />
        </linearGradient>
      </defs>
      <path d="M4 32 A28 28 0 0 1 60 32 Z" fill="url(#sun-mark-gradient)" />
    </svg>
  );
}
```

- [ ] **Step 3: Place it on the login page**

In `src/app/(auth)/login/page.tsx`, import `SunMark` and render it directly above the existing heading or form:

```tsx
<div className="mb-6 flex justify-center">
  <SunMark />
</div>
```

Keep the page's existing structure, heading text, and form untouched.

- [ ] **Step 4: Verify**

Run: `npm run build`
Expected: build succeeds.

Run: `npm run dev` and open `http://localhost:3000/login`. The sun arc renders above the form in a red-to-amber gradient. Stop the server.

- [ ] **Step 5: Commit**

```bash
git add src/components/brand/sun-mark.tsx "src/app/(auth)/login/page.tsx"
git commit -m "feat: add SunMark to the login page"
```

---

### Task 9: Confirm the bundle budget held

**Files:**
- Modify: `README.md`

**Interfaces:**
- Consumes: everything above.
- Produces: a recorded first-load JS figure.

- [ ] **Step 1: Build and read the route table**

Run: `npm run build`
Expected: the route table prints a **First Load JS** column. Note the largest value.

- [ ] **Step 2: Check it against the budget**

Budget: **≤ 120 KB gzipped** (SDD NFR: ≤3 s initial load on simulated 3G).

If it exceeds the budget, the first suspect is `lucide-react` failing to tree-shake. A figure in the megabytes means the barrel import defeated it — which `tests/icons.test.ts` should have prevented, so check whether any file bypassed the allowlist.

- [ ] **Step 3: Record it**

Add to `README.md`:

```markdown
## Performance budget

First-load JS budget: 120 KB gzipped. Target: LCP <= 3.0s on simulated 3G
(SDD NFR "connettivita/leggerezza").

| Date | Largest first-load JS | Note |
|---|---|---|
| 2026-08-18 | (measured value) | After the Malawian flag visual identity |
```

Replace `(measured value)` with the actual figure from Step 1 — an unfilled placeholder defeats the point of the record.

- [ ] **Step 4: Final full verification**

Run: `npm test`
Expected: no regression against the Task 1 baseline.

Run: `npm run typecheck`
Expected: no errors.

Run: `npm run lint`
Expected: no new errors.

- [ ] **Step 5: Commit**

```bash
git add README.md
git commit -m "docs: record first-load JS after visual identity work"
```

---

## Self-Review

**Spec coverage** — against the design doc's "Visual design" section:

| Spec item | Task |
|---|---|
| Brand tokens (black, red, green, sun) | Task 2 |
| Status ramp stays off-flag | Task 2 — reuses existing `danger`/`warn`/`success`/`accent` rather than duplicating |
| Brand/status separation enforced | Task 2, `tests/palette.test.ts` |
| `.tabular` for money columns | Already exists — Task 2 test guards against duplication |
| Lucide allowlist + barrel guard | Task 3 |
| Status never by hue alone | Tasks 4 and 5 |
| Blocked operation states its reason | Already enforced by the required `reason` prop; Task 5 adds the icon |
| RF-12 multi-error display | Task 5, `details` prop |
| Black sidebar, red masthead rule | Task 7 |
| Green active-nav item | **Not implemented — see gap 1** |
| SunMark, login only | Task 8 |
| Contrast verified | Task 2 Step 5 |
| 120 KB budget | Task 9 |

**Gaps, stated rather than hidden:**

1. **Green active-item indicator is not built.** `SideNav` is a server component with no access to the current pathname. Implementing it needs either `usePathname()` (making the nav a client component, which costs JS against the 3G budget) or threading the path down from each page. Both are real design decisions beyond a colour change, so this plan lands the black sidebar and leaves the active indicator for a follow-up. The green token is defined and ready.
2. **`--color-brand-green` is defined but unused after Task 2.** It exists for the active indicator above. `tests/palette.test.ts` asserts it is defined, so it will not be silently dropped.
3. **Contrast measurement is manual.** Task 2 Step 5 asks a human to read a contrast checker. Automating it would need a colour library, which the no-new-dependencies constraint rules out for a one-time check.
4. **`#2f8f31` deviates from the flag's `#339e35`.** Darkened for contrast headroom on white text. Visually near-identical; recorded here so it is a decision, not a typo.

**Type consistency:** `BadgeTone` unchanged (Task 4). `BlockingVariant` unchanged; `details?: string[]` added (Task 5). `NavItem` gains `icon` (Task 6) — `navItemsFor` filters without inspecting fields, so it needs no change. Icon export names in Task 3 match every consumer in Tasks 4–6.

**Placeholder scan:** one intentional fill-in — the measured bundle figure in Task 9 Step 3, unknowable before the build runs, with its step stating explicitly to replace it.
