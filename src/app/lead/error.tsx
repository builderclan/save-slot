"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertCircle, RefreshCw, Home } from "lucide-react";

export default function LeadError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Lead workspace error caught by boundary:", error);
  }, [error]);

  return (
    <div className="flex-1 w-full flex flex-col items-center justify-center px-4 py-16 sm:px-6 lg:px-8 bg-zinc-50/50">
      <div className="max-w-md w-full text-center space-y-6">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 text-amber-600">
          <AlertCircle className="w-6 h-6" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-900">
            Organizer Workspace couldn&apos;t load
          </h1>
          <p className="text-sm text-zinc-600 leading-relaxed">
            Something interrupted loading your events and proposals. Retry loading or head back to the campus calendar.
          </p>
          {error?.digest && (
            <p className="text-[11px] font-mono text-zinc-400 pt-1">
              Ref: {error.digest}
            </p>
          )}
        </div>

        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => reset()}
            className="w-full sm:w-auto btn-base btn-primary text-sm"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            <span>Retry</span>
          </button>
          <Link
            href="/"
            className="w-full sm:w-auto btn-base btn-secondary text-sm"
          >
            <Home className="w-4 h-4" aria-hidden="true" />
            <span>Campus calendar</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
