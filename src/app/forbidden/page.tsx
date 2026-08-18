export default function ForbiddenPage() {
  return (
    <div
      role="alert"
      className="rounded border border-danger-border bg-danger-surface p-4 text-sm text-danger"
    >
      You do not have permission to access this page.
    </div>
  );
}
