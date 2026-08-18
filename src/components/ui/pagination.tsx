import Link from "next/link";
import type { Route } from "next";

/**
 * Plain <Link>s, no client JS — a page navigation, not a fetch. Sales,
 * expenses and the audit log all paginate through this; an unpaginated
 * audit log is the most likely payload to blow the 3G budget.
 */
export function Pagination({
  page,
  pageCount,
  baseHref,
}: {
  page: number;
  pageCount: number;
  /** Path without the page query param, e.g. "/sales". */
  baseHref: string;
}) {
  if (pageCount <= 1) return null;

  const hrefFor = (targetPage: number) =>
    (targetPage === 1 ? baseHref : `${baseHref}?page=${targetPage}`) as Route;

  return (
    <nav aria-label="Pagination" className="flex items-center justify-center gap-4 pt-4 text-sm">
      {page > 1 ? (
        <Link href={hrefFor(page - 1)} className="text-accent underline">
          Previous
        </Link>
      ) : (
        <span className="text-muted">Previous</span>
      )}
      <span className="text-muted">
        Page {page} of {pageCount}
      </span>
      {page < pageCount ? (
        <Link href={hrefFor(page + 1)} className="text-accent underline">
          Next
        </Link>
      ) : (
        <span className="text-muted">Next</span>
      )}
    </nav>
  );
}
