/**
 * The rising sun of the Malawian flag, as inline SVG (~400 bytes, no image
 * request and no extra round trip). Login page only — the one expressive
 * surface in an app that is otherwise deliberately plain, because operators
 * work in it all day on a constrained connection.
 *
 * Decorative by default: wherever it renders, the company name already sits
 * beside it as real text, so announcing it again would only repeat. Pass a
 * label if that ever stops being true.
 *
 * The gradient id is static: exactly one SunMark renders per page.
 */
export function SunMark({ size = 64, label }: { size?: number; label?: string }) {
  return (
    <svg
      width={size}
      height={size / 2}
      viewBox="0 0 64 32"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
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
