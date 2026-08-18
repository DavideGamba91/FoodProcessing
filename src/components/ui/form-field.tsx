/**
 * Wraps a label, optional hint, and inline error list around any input.
 * Every form field in the app goes through this, which is what makes the
 * RF-12 inline-error presentation uniform.
 */
export function FormField({
  id,
  label,
  required = false,
  hint,
  errors,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  hint?: string | undefined;
  errors?: string[] | undefined;
  children: React.ReactNode;
}) {
  const hasErrors = errors && errors.length > 0;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = hasErrors ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
        {required && <span aria-hidden="true"> *</span>}
      </label>
      {/* Cloning would be fragile; children are expected to read
          aria-describedby/aria-invalid from context via explicit props at
          the call site, so this component just renders the wiring IDs. */}
      <div aria-describedby={describedBy}>{children}</div>
      {hint && (
        <p id={hintId} className="text-xs text-muted">
          {hint}
        </p>
      )}
      {hasErrors && (
        <ul id={errorId} className="flex flex-col gap-0.5 text-xs text-danger">
          {errors!.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
