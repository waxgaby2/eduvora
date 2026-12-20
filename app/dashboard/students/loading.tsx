export default function Loading() {
  return (
    <div role="status" aria-label="Loading students" className="animate-pulse space-y-4">
      <div className="h-8 w-40 rounded-xl bg-slate-200" />
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-20 rounded-2xl bg-slate-200" />
        ))}
      </div>
      <div className="space-y-2 rounded-2xl bg-white p-3">
        <div className="h-11 rounded-xl bg-slate-200" />
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-14 rounded-xl bg-slate-100" />
        ))}
      </div>
    </div>
  );
}
