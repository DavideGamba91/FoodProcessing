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
      {/*
       * Malawian flag chrome: black sidebar, red rule under the masthead.
       * Brand colour is confined to this frame so it never competes with the
       * status ramp (danger/warn/success) that carries meaning in the content
       * area — see the palette note in globals.css.
       */}
      <aside className="w-56 bg-brand-black">
        <div className="border-b border-white/15 p-4 text-sm font-semibold text-white">
          FoodProcessing
        </div>
        <SideNav role={role} />
      </aside>
      <div className="flex flex-1 flex-col">
        <header className="flex items-center justify-end border-b-[3px] border-brand-red p-4">
          <UserMenu username={username} role={role} />
        </header>
        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
