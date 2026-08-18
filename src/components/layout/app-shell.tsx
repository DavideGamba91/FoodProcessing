import type { Role } from "@prisma/client";
import { SideNav } from "./side-nav";
import { UserMenu } from "./user-menu";

export function AppShell({
  role,
  username,
  children,
}: {
  role: Role;
  username: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-full flex-1">
      <aside className="w-56 border-r border-border-subtle bg-surface">
        <div className="border-b border-border-subtle p-4 text-sm font-semibold">
          FoodProcessing
        </div>
        <SideNav role={role} />
      </aside>
      <div className="flex flex-1 flex-col">
        <header className="flex items-center justify-end border-b border-border-subtle p-4">
          <UserMenu username={username} role={role} />
        </header>
        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
