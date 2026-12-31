import { redirect, notFound } from "next/navigation";
import { headers } from "next/headers";
import { getCurrentUser } from "@/server/auth";
import { getDossierPayload } from "@/server/reports";
import { EventDossier } from "@/features/reports/components/event-dossier";
import { campusConfig } from "@/lib/config/campus";

interface PageProps {
  params: Promise<{ id: string }>;
}

async function resolveAppBaseUrl(): Promise<string> {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "");
  if (configured) return configured;

  const h = await headers();
  const rawHost = (h.get("x-forwarded-host") ?? h.get("host") ?? "").split(",")[0].trim();
  if (rawHost && /^[a-zA-Z0-9.-]+(:\d+)?$/.test(rawHost)) {
    const hostname = rawHost.replace(/:\d+$/, "").toLowerCase();
    const isLocal = hostname === "localhost" || hostname === "127.0.0.1";
    const forwardedProto = h.get("x-forwarded-proto")?.split(",")[0].trim();
    const proto =
      forwardedProto === "http" || forwardedProto === "https"
        ? forwardedProto
        : isLocal
          ? "http"
          : "https";
    return `${proto}://${rawHost}`;
  }

  return `https://${campusConfig.shortName.toLowerCase()}.saveslot.app`;
}

export default async function EventDossierPage({ params }: PageProps) {
  const { id } = await params;
  const session = await getCurrentUser();
  if (!session) {
    redirect(`/login?returnTo=/reports/events/${id}`);
  }

  const result = await getDossierPayload(id, session);
  if (!result.ok) {
    if (result.status === 403) redirect("/");
    notFound();
  }

  const baseUrl = await resolveAppBaseUrl();
  const verifyUrl = result.data.event.reference_number
    ? `${baseUrl}/verify/${result.data.event.reference_number}`
    : `${baseUrl}/verify/${id}`;

  return <EventDossier {...result.data} verifyUrl={verifyUrl} />;
}
