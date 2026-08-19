"use client";

import { useState } from "react";
import { IconMenu, IconClose } from "@/components/ui/icons";

/**
 * Below md, SideNav is rendered off-canvas: this wraps it with the
 * hamburger button that reveals it and the backdrop/panel that hosts it.
 * Only this toggle is a client component — SideNav itself stays server-
 * rendered (it awaits navItemsFor()) and is passed in as children.
 *
 * At md and above the toggle button and backdrop are hidden entirely and
 * `children` is rendered through the plain static sidebar in AppShell, so
 * desktop pays nothing for this component beyond the unused markup.
 */
export function MobileNav({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open navigation"
        aria-expanded={open}
        className="rounded p-2 hover:bg-surface md:hidden"
      >
        <IconMenu size={20} aria-hidden="true" />
      </button>

      {open && (
        // The backdrop and panel are both mounted only while open, so
        // closed state costs nothing beyond the button above.
        <div className="fixed inset-0 z-40 md:hidden">
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-black/50"
          />
          <div className="relative flex h-full w-64 flex-col bg-brand-black">
            <div className="flex items-center justify-end p-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close navigation"
                className="rounded p-2 text-white/80 hover:bg-white/10 hover:text-white"
              >
                <IconClose size={20} aria-hidden="true" />
              </button>
            </div>
            {/* Closing on link click matters here: SideNav's links don't
                know about this panel, so without this the panel would stay
                open across a navigation and cover the new page. */}
            <div onClick={() => setOpen(false)}>{children}</div>
          </div>
        </div>
      )}
    </>
  );
}
