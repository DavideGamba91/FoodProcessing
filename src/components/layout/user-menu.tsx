import { logoutAction } from "@/app/(auth)/login/actions";
import { ROLE_LABELS } from "@/lib/auth/permissions.constants";
import type { Role } from "@prisma/client";

export function UserMenu({ username, role }: { username: string; role: Role }) {
  return (
    <div className="flex items-center gap-3 text-sm">
      <div className="text-right">
        <div className="font-medium">{username}</div>
        <div className="text-muted">{ROLE_LABELS[role]}</div>
      </div>
      <form action={logoutAction}>
        <button
          type="submit"
          className="rounded border border-border-subtle px-3 py-1.5 text-sm hover:bg-surface"
        >
          Sign out
        </button>
      </form>
    </div>
  );
}
