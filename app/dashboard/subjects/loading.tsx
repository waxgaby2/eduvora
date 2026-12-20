export default function Loading() {
  return (
    <div role="status" aria-label="Loading subjects" className="animate-pulse space-y-4">
      <div className="h-8 w-40 rounded-xl bg-slate-200" />
      <div className="grid grid-cols-3 gap-2">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-20 rounded-2xl bg-slate-200" />
        ))}
      </div>
      <div className="grid gap-2 md:grid-cols-2">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-24 rounded-2xl bg-slate-200" />
        ))}
      </div>
    </div>
  );
}
