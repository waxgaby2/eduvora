import type { ReactNode } from "react";

export function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:rounded-3xl sm:p-6">
      <h2 className="text-base font-semibold text-slate-900 sm:text-lg">{title}</h2>
      <div className="mt-3 sm:mt-4">{children}</div>
    </section>
  );
}

export function Detail({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className="mt-1 break-words text-slate-900">{value || "\u2014"}</dd>
    </div>
  );
}

export function Chips({ items, empty }: { items: string[]; empty: string }) {
  if (items.length === 0) return <p className="text-sm text-slate-500">{empty}</p>;
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => (
        <span key={item} className="rounded-full bg-[var(--brand-soft,#eef2ff)] px-3 py-1 text-sm text-[var(--brand,#4338ca)]">
          {item}
        </span>
      ))}
    </div>
  );
}
