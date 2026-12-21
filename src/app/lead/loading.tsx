export default function LeadLoading() {
  return (
    <div className="w-full h-[calc(100vh-3.5rem)] flex flex-col lg:flex-row overflow-hidden bg-white">
      {/* Sidebar Skeleton */}
      <div className="w-full lg:w-60 xl:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-zinc-200/70 bg-white px-3 lg:px-3.5 py-3 lg:py-4 space-y-4">
        <div className="h-8 rounded-lg bg-zinc-100 animate-pulse" />
        <div className="flex lg:flex-col gap-2 overflow-hidden">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="h-8 w-20 lg:w-full rounded-lg bg-zinc-100 animate-pulse shrink-0"
            />
          ))}
        </div>
      </div>

      {/* Main Content Skeleton */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <div className="px-4 py-3.5 sm:px-6 border-b border-zinc-200/80 space-y-1.5">
          <div className="w-36 h-5 rounded bg-zinc-200/80 animate-pulse" />
          <div className="hidden sm:block w-72 h-3.5 rounded bg-zinc-100 animate-pulse" />
        </div>

        <div className="px-4 py-3 sm:px-5 sm:py-3.5 border-b border-zinc-200/80 flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="flex-1 h-[38px] rounded-xl bg-zinc-100 animate-pulse" />
          <div className="grid grid-cols-2 sm:flex gap-2 shrink-0">
            <div className="sm:w-40 h-[38px] rounded-xl bg-zinc-100 animate-pulse" />
            <div className="sm:w-44 h-[38px] rounded-xl bg-zinc-100 animate-pulse" />
          </div>
        </div>

        <div className="divide-y divide-zinc-100">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="px-4 py-3.5 sm:px-5 sm:py-4 flex items-start gap-3.5 sm:gap-4"
            >
              <div className="w-11 h-12 rounded-lg bg-zinc-100 animate-pulse shrink-0" />
              <div className="flex-1 min-w-0 space-y-2 pt-0.5">
                <div className="w-48 sm:w-72 h-4 rounded bg-zinc-200/80 animate-pulse" />
                <div className="w-36 sm:w-64 h-3 rounded bg-zinc-100 animate-pulse" />
              </div>
              <div className="w-24 h-7 rounded-lg bg-zinc-100 animate-pulse shrink-0" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
