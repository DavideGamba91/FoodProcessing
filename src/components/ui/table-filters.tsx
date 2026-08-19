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
  const hasDateField = fields.some((field) => field.kind === "date");

  return (
    <form method="get" action={action} className="flex flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:gap-x-3 sm:gap-y-2">
      {hidden &&
        Object.entries(hidden).map(([name, value]) =>
          value === undefined || value === "" ? null : (
            <input key={name} type="hidden" name={name} value={value} />
          ),
        )}

      {/*
       * Every field is the same three-part stack — label, then a control of
       * identical height — so the row aligns on the baseline of the inputs.
       *
       * Date fields deliberately do NOT use DateField here: it appends a
       * "Format: dd/mm/yyyy" hint below the input, and one field carrying a
       * trailing line while its neighbours do not is exactly what knocked the
       * Sales and Expenses filter rows out of alignment. The hint earns its
       * place on a data-entry form; in a compact filter bar it does not.
       */}
      {fields.map((field) => {
        const id = `filter-${field.name}`;
        const value = values[field.name] ?? "";
        const controlClasses =
          "h-9 w-full rounded border border-border-subtle bg-background px-3 text-sm sm:w-auto";

        return (
          <div key={field.name} className="flex flex-col gap-1.5">
            <label htmlFor={id} className="text-xs font-medium text-muted">
              {field.label}
            </label>
            {field.kind === "select" ? (
              <select id={id} name={field.name} defaultValue={value} className={controlClasses}>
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
                type={field.kind === "date" ? "date" : "text"}
                defaultValue={value}
                placeholder={field.kind === "text" ? field.placeholder : undefined}
                className={controlClasses}
              />
            )}
          </div>
        );
      })}

      {/* h-9 matches the controls above so the whole row sits on one baseline
          at sm+; full-width on phone like the fields above it. */}
      <button
        type="submit"
        className="h-9 w-full rounded bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover sm:w-auto"
      >
        Apply
      </button>

      {hasActiveFilter && (
        <Link
          href={action as Route}
          className="inline-flex h-9 items-center px-1 text-sm text-accent underline"
        >
          Clear
        </Link>
      )}

      {/*
       * One hint for the row rather than one under each date input: the native
       * picker renders in the OS locale, so the expected format still needs
       * saying, but repeating it per field is what broke the alignment.
       * basis-full puts it on its own line under the controls.
       */}
      {hasDateField && (
        <p className="basis-full text-xs text-muted">Dates: dd/mm/yyyy</p>
      )}
    </form>
  );
}
