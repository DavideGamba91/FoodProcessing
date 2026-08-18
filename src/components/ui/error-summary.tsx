"use client";

import { useEffect, useRef } from "react";

export interface ErrorSummaryItem {
  message: string;
  /** When present, the item links to the offending field's id. */
  fieldId?: string;
}

/**
 * RF-12: every validation failure must be reported at once, not just the
 * first. This is the primary surface for that — a single alert region
 * listing every problem, focused on mount so a screen reader announces it
 * immediately, with each item linking to its field.
 */
export function ErrorSummary({
  title = "Please fix the following:",
  errors,
}: {
  title?: string;
  errors: ErrorSummaryItem[];
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (errors.length > 0) {
      ref.current?.focus();
    }
  }, [errors]);

  if (errors.length === 0) return null;

  return (
    <div
      ref={ref}
      role="alert"
      tabIndex={-1}
      className="rounded border border-danger-border bg-danger-surface p-4 text-sm text-danger"
    >
      <p className="font-medium">{title}</p>
      <ul className="mt-2 list-inside list-disc">
        {errors.map((error, index) => (
          <li key={`${error.fieldId ?? "general"}-${index}`}>
            {error.fieldId ? (
              <a href={`#${error.fieldId}`} className="underline">
                {error.message}
              </a>
            ) : (
              error.message
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
