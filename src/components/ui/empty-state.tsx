import Link from "next/link";
import type { Route } from "next";

export function EmptyState({
  message,
  actionHref,
  actionLabel,
}: {
  message: string;
  actionHref?: Route | undefined;
  actionLabel?: string | undefined;
}) {
  return (
    <div className="rounded border border-border-subtle bg-surface p-8 text-center">
      <p className="text-sm text-muted">{message}</p>
      {actionHref && actionLabel && (
        <Link href={actionHref} className="mt-3 inline-block text-sm text-accent underline">
          {actionLabel}
        </Link>
      )}
    </div>
  );
}
