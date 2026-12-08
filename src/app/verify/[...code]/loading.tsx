export default function PublicVerifyLoading() {
  return (
    <div className="min-h-screen bg-zinc-50 flex items-center justify-center p-4">
      <div className="max-w-lg w-full bg-white rounded-2xl border border-zinc-200 p-6 sm:p-8 space-y-5 shadow-xs">
        <div className="flex items-center gap-3 pb-4 border-b border-zinc-100">
          <div className="w-10 h-10 rounded-xl bg-zinc-200/80 animate-pulse shrink-0" />
          <div className="space-y-2 flex-1">
            <div className="w-40 h-4 rounded bg-zinc-200 animate-pulse" />
            <div className="w-28 h-3 rounded bg-zinc-100 animate-pulse" />
          </div>
        </div>

        <div className="space-y-3">
          <div className="w-full h-5 rounded bg-zinc-200/80 animate-pulse" />
          <div className="w-3/4 h-3.5 rounded bg-zinc-100 animate-pulse" />
          <div className="w-2/3 h-3.5 rounded bg-zinc-100 animate-pulse" />
        </div>
      </div>
    </div>
  );
}
