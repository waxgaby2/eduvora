"use client";

export default function SubjectsError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div role="alert" className="rounded-3xl border border-slate-200 bg-white p-10 text-center">
      <h2 className="text-lg font-semibold text-slate-900">We could not load your subjects</h2>
      <p className="mt-1 text-sm text-slate-500">Check your connection and try again.</p>
      <button type="button" onClick={reset} className="mt-5 cursor-pointer rounded-xl bg-[var(--brand,#4338ca)] px-5 py-3 text-sm font-medium text-white hover:bg-[var(--brand-dark,#3730a3)]">
        Try again
      </button>
    </div>
  );
}
