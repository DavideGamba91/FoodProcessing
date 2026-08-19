import { logoutAction } from "@/app/(auth)/login/actions";
import { ROLE_LABELS } from "@/lib/auth/permissions.constants";
import type { Role } from "@prisma/client";

export function UserMenu({ username, role }: { username: string; role: Role }) {
  return (
    <div className="flex items-center gap-2 text-sm sm:gap-3">
      {/* The role line is dropped below sm: next to the hamburger and the
          "Balaka's Best" wordmark, the full two-line block left too little
          room and wrapped onto its own line. Username alone still identifies
          who's signed in; the role is one tap away either way. */}
      <div className="text-right">
        <div className="font-medium">{username}</div>
        <div className="hidden text-muted sm:block">{ROLE_LABELS[role]}</div>
      </div>
      <form action={logoutAction}>
        <button
          type="submit"
          className="rounded border border-border-subtle px-2 py-1.5 text-sm hover:bg-surface sm:px-3"
        >
          Sign out
        </button>
      </form>
    </div>
  );
}
