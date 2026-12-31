"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { toast } from "sonner";
import { LayoutDashboard, GraduationCap, Users, Library, BookOpen, ClipboardList, Calendar, Palette, Settings, LogOut, CalendarRange, Award } from "lucide-react";
import { createClient } from "@/app/lib/client";

// Add an href when a page is built
const menuItems = [
  { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { name: "Students", href: "/dashboard/students", icon: GraduationCap },
  { name: "Teachers", href: "/dashboard/teachers", icon: Users },
  { name: "Classes", href: "/dashboard/classes", icon: BookOpen },
  { name: "Subjects", href: "/dashboard/subjects", icon: Library },
  { name: "Academic sessions", href: "/dashboard/academic-sessions", icon: CalendarRange },
  { name: "Assessment & Grading", href: "/dashboard/assessment-grading", icon: Award },
  { name: "Attendance", href: "/dashboard/attendance", icon: ClipboardList },
  { name: "Calendar", icon: Calendar },
  { name: "Branding", href: "/dashboard/branding", icon: Palette },
  { name: "Settings", icon: Settings },
];

export function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const isActive = (href: string) =>
    href === "/dashboard" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <ul className="space-y-2">
      {menuItems.map(({ name, href, icon: Icon }) => (
        <li key={name}>
          {href ? (
            <Link
              href={href}
              onClick={onNavigate}
              aria-current={isActive(href) ? "page" : undefined}
              className={`flex items-center gap-3 rounded-2xl px-4 py-3 font-medium focus-visible:ring-2 focus-visible:ring-[var(--brand)] ${
                isActive(href)
                  ? "bg-[var(--brand-soft)] text-[var(--brand)]"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Icon size={18} aria-hidden />
              {name}
            </Link>
          ) : (
            <span aria-disabled="true" className="flex items-center gap-3 rounded-2xl px-4 py-3 font-medium text-slate-400">
              <Icon size={18} aria-hidden />
              {name}
              <span className="ml-auto rounded-full bg-slate-100 px-2 py-0.5 text-xs">Soon</span>
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

export function LogoutButton() {
  const [pending, setPending] = useState(false);

  async function handleLogout() {
    setPending(true);
    try {
      const { error } = await createClient().auth.signOut();
      if (error) throw error;
      window.location.href = "/login";
    } catch {
      toast.error("Could not log out. Please try again.");
      setPending(false);
    }
  }

  return (
    <div className="border-t border-slate-200 p-4">
      <button
          type="button"
          onClick={handleLogout}
          disabled={pending}
          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-red-100 py-3 text-sm font-medium text-red-500 transition hover:bg-red-50 disabled:opacity-50"
        >
          <LogOut size={18} aria-hidden />
          {pending ? "Logging out..." : "Logout"}
      </button>
    </div>
  );
}
