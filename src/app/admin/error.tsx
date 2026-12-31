"use client";

import { LayoutDashboard, ShieldAlert } from "lucide-react";
import { RouteErrorView } from "@/components/ui/route-error-view";

export default function AdminError({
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
      eyebrow="Admin Console Exception"
      eyebrowClassName="text-rose-600"
      title="Administrative View Unavailable"
      description="An error occurred while loading administrative event triage or community data. You can attempt to retry the query or return to the main notice board."
      retryLabel="Retry Queue"
      digestPrefix="Error Digest:"
      icon={<ShieldAlert className="w-6 h-6" aria-hidden="true" />}
      iconContainerClassName="bg-rose-50 border-rose-200 text-rose-600"
      secondaryLink={{
        href: "/admin",
        label: "Admin Home",
        icon: <LayoutDashboard className="w-4 h-4" aria-hidden="true" />,
      }}
      homeLink={{ href: "/", label: "Notice Board" }}
      logLabel="Admin dashboard error caught by boundary:"
    />
  );
}
