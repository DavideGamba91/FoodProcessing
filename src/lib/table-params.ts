import { parseIsoDateStrict } from "@/lib/format/date";

/**
 * Sort and filter state lives in the URL, not in client state: the tables are
 * server-rendered with no client JS (see data-table.tsx), and sorting has to
 * apply to the whole result set rather than the 25 rows of the current page.
 *
 * Every parser here is total. An unknown sort key or a hand-edited direction
 * falls back to the page default rather than reaching Prisma, which would
 * otherwise throw on an invalid orderBy field — the sort key is interpolated
 * into a Prisma query, so the allowlist is a correctness boundary, not a
 * convenience.
 */

export type SortDir = "asc" | "desc";

export interface SortState {
  key: string;
  dir: SortDir;
}

/**
 * Resolves the requested ordering against a per-page allowlist.
 *
 * The key decides: if the requested key is not allowed, the fallback is
 * returned whole, direction included. Honouring a direction for a column that
 * was rejected would show rows ordered by something other than the header the
 * user clicked.
 */
export function parseSort(
  params: { sort?: string | undefined; dir?: string | undefined },
  allowed: readonly string[],
  fallback: SortState,
): SortState {
  if (!params.sort || !allowed.includes(params.sort)) {
    return { key: fallback.key, dir: fallback.dir };
  }
  const dir: SortDir = params.dir === "asc" || params.dir === "desc" ? params.dir : fallback.dir;
  return { key: params.sort, dir };
}

/**
 * Builds a path carrying only the params that have a value, correctly encoded.
 *
 * Dropping empty values keeps a cleared filter out of the URL entirely, so the
 * unfiltered table has one canonical address rather than one per combination
 * of blank fields.
 */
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
 * Adapter over the existing strict parser, which already rejects non-calendar
 * dates (RF-10) by round-tripping the parsed value. Converts its null to
 * undefined so it composes with the spread-conditional `where` idiom used
 * across the app.
 */
export function parseDateParam(value: string | undefined): Date | undefined {
  if (!value) return undefined;
  return parseIsoDateStrict(value) ?? undefined;
}
