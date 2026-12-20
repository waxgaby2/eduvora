import type { LucideIcon } from "lucide-react";

export function StatCard({ title, shortTitle, value, icon: Icon }: { title: string; shortTitle?: string; value: number | string; icon: LucideIcon }) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm transition-shadow hover:shadow-md sm:rounded-3xl sm:p-5">
      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand)] sm:h-10 sm:w-10 sm:rounded-2xl"><Icon size={18} aria-hidden /></div>
      <h2 className="mt-3 text-xs font-medium leading-tight text-slate-500 sm:mt-4 sm:text-sm"><span className="sm:hidden">{shortTitle ?? title}</span><span className="hidden sm:inline">{title}</span></h2>
      <p className="mt-1 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">{value}</p>
    </div>
  );
}
