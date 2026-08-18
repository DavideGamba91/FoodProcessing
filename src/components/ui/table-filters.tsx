import Link from "next/link";
import type { Route } from "next";
import { DateField } from "./date-field";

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
 * Generalises the filter form already used on the statistics page.
 *
 * `hidden` matters more than it looks: a GET form replaces the entire query
 * string, so without carrying the active sort through as hidden inputs,
 * applying a filter would silently reset the table's ordering.
 */
export function TableFilters({
  action,
  fields,
  values,
  hidden,
}: {
  action: string;
  fields: FilterField[];
  values: Record<string, string | undefined>;
  /** Params to preserve across submit — the active sort, typically. */
  hidden?: Record<string, string | undefined>;
}) {
  const hasActiveFilter = fields.some((field) => {
    const value = values[field.name];
    return value !== undefined && value !== "";
  });

  return (
    <form method="get" action={action} className="flex flex-wrap items-end gap-3">
      {hidden &&
        Object.entries(hidden).map(([name, value]) =>
          value === undefined || value === "" ? null : (
            <input key={name} type="hidden" name={name} value={value} />
          ),
        )}

      {fields.map((field) => {
        const id = `filter-${field.name}`;
        const value = values[field.name] ?? "";

        if (field.kind === "date") {
          return <DateField key={field.name} id={id} name={field.name} label={field.label} defaultValue={value} />;
        }

        return (
          <div key={field.name} className="flex flex-col gap-1">
            <label htmlFor={id} className="text-sm font-medium">
              {field.label}
            </label>
            {field.kind === "select" ? (
              <select
                id={id}
                name={field.name}
                defaultValue={value}
                className="rounded border border-border-subtle px-3 py-2 text-sm"
              >
                {field.options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            ) : (
              <input
                id={id}
                name={field.name}
                type="text"
                defaultValue={value}
                placeholder={field.placeholder}
                className="rounded border border-border-subtle px-3 py-2 text-sm"
              />
            )}
          </div>
        );
      })}

      <button
        type="submit"
        className="rounded bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover"
      >
        Apply
      </button>

      {hasActiveFilter && (
        <Link href={action as Route} className="px-2 py-2 text-sm text-accent underline">
          Clear
        </Link>
      )}
    </form>
  );
}
