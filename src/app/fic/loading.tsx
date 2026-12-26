export default function FicLoading() {
  return (
    <div className="w-full h-[calc(100vh-3.5rem)] flex flex-col lg:flex-row overflow-hidden bg-white">
      {/* Sidebar Skeleton */}
      <div className="w-full lg:w-60 xl:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-zinc-200/70 bg-white px-3 lg:px-3.5 py-3 lg:py-4 space-y-4">
        <div className="h-6 w-24 hidden lg:block rounded bg-zinc-100 animate-pulse" />
        <div className="flex lg:flex-col gap-2 overflow-hidden">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-8 w-24 lg:w-full rounded-lg bg-zinc-100 animate-pulse shrink-0"
            />
          ))}
        </div>
      </div>

      {/* Main Content Skeleton */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <div className="px-4 py-3 sm:px-6 border-b border-zinc-200/80 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <div className="w-32 h-5 rounded bg-zinc-200/80 animate-pulse" />
            <div className="w-16 h-5 rounded-full bg-zinc-100 animate-pulse" />
          </div>
          <div className="w-20 h-8 rounded-xl bg-zinc-100 animate-pulse shrink-0" />
        </div>

        <div className="divide-y divide-zinc-100">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="px-4 py-4 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5"
            >
              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex gap-2">
                  <div className="w-16 h-5 rounded bg-zinc-100 animate-pulse" />
                  <div className="w-20 h-5 rounded bg-zinc-100 animate-pulse" />
                </div>
                <div className="w-56 sm:w-80 h-4 rounded bg-zinc-200/80 animate-pulse" />
                <div className="w-48 sm:w-72 h-3 rounded bg-zinc-100 animate-pulse" />
              </div>
              <div className="flex gap-2 shrink-0">
                <div className="w-20 h-8 rounded-xl bg-zinc-100 animate-pulse" />
                <div className="w-20 h-8 rounded-xl bg-zinc-100 animate-pulse" />
                <div className="w-32 h-8 rounded-xl bg-zinc-200/70 animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
