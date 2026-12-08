export default function EventDossierLoading() {
  return (
    <div className="min-h-screen bg-zinc-50 py-8 px-4">
      <div className="max-w-4xl mx-auto bg-white rounded-2xl border border-zinc-200 p-6 sm:p-8 space-y-6 shadow-xs">
        <div className="flex items-start justify-between gap-4 border-b border-zinc-200 pb-5">
          <div className="space-y-2.5 flex-1">
            <div className="w-32 h-3 rounded bg-zinc-200/80 animate-pulse" />
            <div className="w-72 max-w-full h-6 rounded-lg bg-zinc-200 animate-pulse" />
            <div className="w-48 h-3.5 rounded bg-zinc-100 animate-pulse" />
          </div>
          <div className="w-20 h-20 rounded-xl bg-zinc-100 animate-pulse shrink-0" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="p-4 rounded-xl border border-zinc-100 bg-zinc-50/60 space-y-2"
            >
              <div className="w-20 h-2.5 rounded bg-zinc-200/70 animate-pulse" />
              <div className="w-32 h-4 rounded bg-zinc-200/90 animate-pulse" />
            </div>
          ))}
        </div>

        <div className="space-y-2.5">
          <div className="w-40 h-4 rounded bg-zinc-200/80 animate-pulse" />
          <div className="w-full h-24 rounded-xl bg-zinc-100/80 animate-pulse" />
        </div>
      </div>
    </div>
  );
}
