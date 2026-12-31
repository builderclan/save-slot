"use client";

import { Award, ShieldAlert } from "lucide-react";
import { RouteErrorView } from "@/components/ui/route-error-view";

export default function PrincipalError({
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
      eyebrow="Executive Portal Exception"
      eyebrowClassName="text-purple-700"
      title="Executive Desk Unavailable"
      description="An unexpected error occurred while loading executive event approval queues or master schedules. You can retry the inbox or return to the main notice board."
      retryLabel="Reload Desk"
      retryClassName="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-purple-700 text-white text-sm font-medium shadow-xs hover:bg-purple-800 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
      digestPrefix="Error Digest:"
      icon={<ShieldAlert className="w-6 h-6" aria-hidden="true" />}
      iconContainerClassName="bg-purple-50 border-purple-200 text-purple-700"
      secondaryLink={{
        href: "/principal",
        label: "Desk Home",
        icon: <Award className="w-4 h-4" aria-hidden="true" />,
      }}
      homeLink={{ href: "/", label: "Notice Board" }}
      logLabel="Executive Desk error caught by boundary:"
    />
  );
}
