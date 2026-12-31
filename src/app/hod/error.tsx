"use client";

import { RouteErrorView } from "@/components/ui/route-error-view";

export default function HodError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <RouteErrorView
      error={error}
      reset={reset}
      title="HOD Desk couldn't load"
      description="Something interrupted loading your department review queue. Retry loading or head back to the campus calendar."
      retryLabel="Retry"
      homeLink={{ href: "/", label: "Campus calendar" }}
      logLabel="HOD desk error caught by boundary:"
    />
  );
}
