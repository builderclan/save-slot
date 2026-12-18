export default function NoticeBoardLoading() {
  return (
    <div className="w-full flex-1 flex flex-col bg-white min-h-0">
      {/* Mobile Secondary Bar (< lg) */}
      <div className="lg:hidden border-b border-zinc-200/80 bg-white shrink-0">
        {/* Mobile View Switcher (< md) */}
        <div className="md:hidden px-4 pt-2.5 pb-2 border-b border-zinc-100 bg-zinc-50/50">
          <div className="grid grid-cols-3 p-1 rounded-xl bg-zinc-100/90 border border-zinc-200/80 gap-1">
            <div className="h-7 rounded-lg bg-white shadow-2xs animate-pulse" />
            <div className="h-7 rounded-lg bg-zinc-200/50 animate-pulse" />
            <div className="h-7 rounded-lg bg-zinc-200/50 animate-pulse" />
          </div>
        </div>

        {/* Search & Filters Row */}
        <div className="px-3.5 py-2 flex items-center justify-between gap-2 bg-white">
          <div className="flex-1 h-8 rounded-xl bg-zinc-100 animate-pulse" />
          <div className="w-20 h-8 rounded-xl bg-zinc-100 animate-pulse shrink-0" />
        </div>
      </div>

      {/* Desktop Slim Filter Bar (lg+) */}
      <div className="hidden lg:flex items-center justify-between gap-3 px-6 h-11 border-b border-zinc-200/80 bg-zinc-50/60 shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className="w-48 xl:w-60 h-8 rounded-lg bg-white border border-zinc-200/80 animate-pulse shrink-0" />
          <div className="w-28 h-8 rounded-lg bg-white border border-zinc-200/80 animate-pulse shrink-0" />
          <div className="w-36 h-8 rounded-lg bg-white border border-zinc-200/80 animate-pulse shrink-0" />
          <div className="w-32 xl:w-40 h-8 rounded-lg bg-white border border-zinc-200/80 animate-pulse shrink-0" />
          <div className="w-28 h-8 rounded-lg bg-white border border-zinc-200/80 animate-pulse shrink-0" />
        </div>
        <div className="hidden xl:block w-16 h-4 rounded bg-zinc-200/70 animate-pulse shrink-0" />
      </div>

      {/* Main Calendar Area */}
      <section className="flex-1 flex flex-col min-w-0 min-h-0 bg-white overflow-hidden">
        {/* Weekday Names Header */}
        <div className="grid grid-cols-7 border-b border-zinc-200/70 divide-x divide-zinc-200/70 py-2 bg-white shrink-0">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="flex justify-center">
              <div className="w-7 h-3 rounded bg-zinc-100 animate-pulse" />
            </div>
          ))}
        </div>

        {/* Days Grid (5 weeks = 35 cells) */}
        <div className="grid grid-cols-7 grid-rows-5 divide-x divide-y divide-zinc-200/70 bg-white flex-1 min-h-0 overflow-hidden">
          {Array.from({ length: 35 }).map((_, i) => {
            const hasPrimaryPill = i % 4 === 1 || i % 7 === 3;
            const hasSecondaryPill = i % 9 === 2;
            const isOutsideMonth = i < 2 || i > 32;

            return (
              <div
                key={i}
                className={`min-h-[46px] sm:min-h-[64px] lg:min-h-0 p-1 sm:p-1.5 flex flex-col overflow-hidden ${
                  isOutsideMonth ? "bg-zinc-50/40" : "bg-white"
                }`}
              >
                {/* Day number skeleton */}
                <div className="flex justify-center mb-1">
                  <div
                    className={`w-6 h-6 rounded-md animate-pulse ${
                      i === 11 ? "bg-indigo-100/80" : "bg-zinc-100"
                    }`}
                  />
                </div>

                {/* Desktop event pill skeletons */}
                <div className="hidden lg:block space-y-1 mt-0.5">
                  {hasPrimaryPill && (
                    <div className="w-full h-5 rounded-md bg-indigo-50/70 border border-indigo-100/60 animate-pulse" />
                  )}
                  {hasSecondaryPill && (
                    <div className="w-full h-5 rounded-md bg-zinc-100/80 border border-zinc-200/60 animate-pulse" />
                  )}
                </div>

                {/* Mobile dot skeletons */}
                {hasPrimaryPill && (
                  <div className="sm:hidden flex items-center justify-center gap-1 mt-0.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-200 animate-pulse" />
                    {hasSecondaryPill && (
                      <span className="w-1.5 h-1.5 rounded-full bg-zinc-200 animate-pulse" />
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Mobile Selected Day Agenda Skeleton (< lg) */}
        <div className="lg:hidden border-t border-zinc-200/70 bg-white shrink-0">
          <div className="flex items-center justify-between px-4 py-2.5 bg-zinc-50/70 border-b border-zinc-200/70">
            <div className="w-36 h-3.5 rounded bg-zinc-200/70 animate-pulse" />
            <div className="w-14 h-3 rounded bg-zinc-200/60 animate-pulse" />
          </div>
          <div className="divide-y divide-zinc-100">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="px-4 py-3 flex items-center gap-3">
                <div className="w-2 h-2 rounded-full bg-indigo-200 animate-pulse shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <div className="w-3/5 h-3.5 rounded bg-zinc-100 animate-pulse" />
                  <div className="w-2/5 h-3 rounded bg-zinc-50 animate-pulse" />
                </div>
                <div className="w-12 h-3 rounded bg-zinc-100 animate-pulse shrink-0" />
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
