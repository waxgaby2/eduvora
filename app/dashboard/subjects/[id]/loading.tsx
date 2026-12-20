export default function Loading() {
  return (
    <div role="status" aria-label="Loading subject" className="mx-auto max-w-4xl animate-pulse space-y-6">
      <div className="h-5 w-28 rounded bg-slate-200" />
      <div className="h-24 rounded-3xl bg-slate-200" />
      <div className="h-40 rounded-3xl bg-slate-200" />
      <div className="h-56 rounded-3xl bg-slate-200" />
    </div>
  );
}
