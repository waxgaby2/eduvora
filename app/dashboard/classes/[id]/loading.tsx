export default function Loading() {
  return (
    <div role="status" aria-label="Loading class" className="mx-auto max-w-4xl animate-pulse space-y-4">
      <div className="h-5 w-28 rounded bg-slate-200" />
      <div className="h-28 rounded-2xl bg-slate-200" />
      <div className="h-48 rounded-2xl bg-slate-200" />
      <div className="h-56 rounded-2xl bg-slate-200" />
    </div>
  );
}
