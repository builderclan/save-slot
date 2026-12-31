"use client";

import { RouteErrorView } from "@/components/ui/route-error-view";

export default function ErrorBoundary({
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
      eyebrow="System Notice"
      eyebrowClassName="text-amber-600"
      title="Something went wrong"
      description="An unexpected error occurred while loading this view. You can reload the view or navigate back to the main notice board."
      retryLabel="Try Again"
      homeLink={{ href: "/", label: "Notice Board" }}
      logLabel="Application error caught by boundary:"
    />
  );
}
