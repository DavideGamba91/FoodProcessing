import { requireSession } from "@/lib/auth/guard";
import { AppShell } from "@/components/layout/app-shell";

/**
 * requireSession() here is authentication only (is there a valid, active
 * session?) — not authorization. Each page under this layout separately
 * calls requirePermission() for its specific resource, because different
 * routes need different access levels and a layout-level check cannot
 * express that per-page.
 */
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireSession();

  return (
    <AppShell role={user.role} username={user.username}>
      {children}
    </AppShell>
  );
}
