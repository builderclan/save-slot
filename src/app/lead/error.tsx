"use client";

import { RouteErrorView } from "@/components/ui/route-error-view";

export default function LeadError({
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
      title="Organizer Workspace couldn't load"
      description="Something interrupted loading your events and proposals. Retry loading or head back to the campus calendar."
      retryLabel="Retry"
      homeLink={{ href: "/", label: "Campus calendar" }}
      logLabel="Lead workspace error caught by boundary:"
    />
  );
}
