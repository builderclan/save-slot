"use client";

import { RouteErrorView } from "@/components/ui/route-error-view";

export default function FicError({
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
      title="FIC Desk couldn't load"
      description="Something interrupted loading your community review queue. Retry loading or head back to the campus calendar."
      retryLabel="Retry"
      homeLink={{ href: "/", label: "Campus calendar" }}
      logLabel="FIC desk error caught by boundary:"
    />
  );
}
