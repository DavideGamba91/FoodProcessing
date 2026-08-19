import { FormField } from "./form-field";

/**
 * Native <input type="date">: zero client JS, always yyyy-mm-dd on the
 * wire, and the browser already rejects most non-calendar input. The one
 * cost is that the picker renders in the OS locale, not dd/mm/yyyy — this
 * hint makes the expected format explicit regardless. Every *displayed*
 * date (not input) goes through DateText, which is unconditionally
 * dd/mm/yyyy, so the acceptance criterion on shown dates is unaffected.
 */
export function DateField({
  id,
  name,
  label,
  defaultValue,
  required = false,
  errors,
}: {
  id: string;
  name: string;
  label: string;
  defaultValue?: string | undefined;
  required?: boolean;
  errors?: string[] | undefined;
}) {
  return (
    <FormField id={id} label={label} required={required} hint="Format: dd/mm/yyyy" errors={errors}>
      <input
        id={id}
        name={name}
        type="date"
        defaultValue={defaultValue}
        required={required}
        aria-invalid={errors && errors.length > 0}
        className="w-full rounded border border-border-subtle px-3 py-2 text-sm"
      />
    </FormField>
  );
}
