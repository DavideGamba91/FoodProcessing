"use client";

import { useTransition } from "react";
import { toggleUserActiveAction } from "./actions";

export function UserActiveToggle({ userId, active }: { userId: string; active: boolean }) {
  const [isPending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={isPending}
      onClick={() => startTransition(() => toggleUserActiveAction(userId, !active))}
      className={`text-xs underline disabled:opacity-60 ${active ? "text-danger" : "text-success"}`}
    >
      {active ? "Deactivate" : "Reactivate"}
    </button>
  );
}
