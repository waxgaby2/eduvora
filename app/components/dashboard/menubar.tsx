"use client";

import { useEffect, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import { NavList, LogoutButton } from "./nav";
import { SchoolMark } from "./schoolmark";

export default function Menubar({ schoolName, logoUrl }: { schoolName: string; schoolCode: string; logoUrl?: string | null }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const frame = window.requestAnimationFrame(() => {
      dialogRef.current?.querySelector<HTMLElement>("button, a[href], input, select, textarea, [tabindex]:not([tabindex=\"-1\"])")?.focus();
    });

    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        return;
      }

      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((element) => element.getClientRects().length > 0);

      if (focusable.length === 0) {
        event.preventDefault();
        dialogRef.current.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
      if (previousFocus?.isConnected) previousFocus.focus();
      else triggerRef.current?.focus();
    };
  }, [open]);

  return (
    <div className="lg:hidden">
      <button
        ref={triggerRef}
        type="button"
        aria-label="Open menu"
        aria-expanded={open}
        aria-controls="mobile-navigation-dialog"
        onClick={() => setOpen(true)}
        className="rounded-xl border border-slate-200 bg-white p-2 shadow-sm"
      >
        <Menu size={22} aria-hidden="true" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40 bg-black/50" aria-hidden="true" onClick={() => setOpen(false)} />
          <aside
            ref={dialogRef}
            id="mobile-navigation-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="School navigation"
            tabIndex={-1}
            className="fixed left-0 top-0 z-50 flex h-dvh w-72 flex-col border-r border-slate-200 bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-5">
              <div className="flex min-w-0 items-center gap-3">
                <SchoolMark name={schoolName} logo={logoUrl} size={40} />
                <h2 className="min-w-0 truncate text-base font-semibold text-slate-900">{schoolName}</h2>
              </div>
              <button type="button" aria-label="Close menu" onClick={() => setOpen(false)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
                <X size={22} aria-hidden="true" />
              </button>
            </div>

            <nav aria-label="Main" className="flex-1 overflow-y-auto px-4">
              <NavList onNavigate={() => setOpen(false)} />
            </nav>

            <LogoutButton />

            <div className="border-t border-slate-100 px-6 py-4 text-center text-xs text-slate-400">
              powered by <span className="font-semibold text-slate-500">Ekomee</span>
            </div>
          </aside>
        </>
      )}
    </div>
  );
}
