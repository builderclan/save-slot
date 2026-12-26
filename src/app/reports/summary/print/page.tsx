import { redirect } from "next/navigation";
import { headers } from "next/headers";
import Link from "next/link";
import { getCurrentUser } from "@/server/auth";
import {
  getBulkDossierPayloads,
  type SummaryRegisterFilters,
} from "@/server/reports";
import { EventDossier } from "@/features/reports/components/event-dossier";
import { PrintControls } from "@/features/reports/components/print-controls";
import { campusConfig } from "@/lib/config/campus";

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function getParam(
  params: Record<string, string | string[] | undefined>,
  key: string
): string | undefined {
  const value = params[key];
  const raw = Array.isArray(value) ? value[0] : value;
  return raw?.trim() || undefined;
}

async function resolveAppBaseUrl(): Promise<string> {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "");
  if (configured) return configured;

  const h = await headers();
  const rawHost = (h.get("x-forwarded-host") ?? h.get("host") ?? "")
    .split(",")[0]
    .trim();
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

export default async function BulkDossierPacketPage({ searchParams }: PageProps) {
  const session = await getCurrentUser();
  if (!session) {
    redirect("/login?returnTo=/reports/summary/print");
  }

  const rawParams = await searchParams;
  const originTypeRaw = getParam(rawParams, "originType");
  const communityScopeRaw = getParam(rawParams, "communityScope");

  const filters: SummaryRegisterFilters = {
    academicYear: getParam(rawParams, "academicYear"),
    startDate: getParam(rawParams, "startDate"),
    endDate: getParam(rawParams, "endDate"),
    originType:
      originTypeRaw === "community" ||
      originTypeRaw === "department" ||
      originTypeRaw === "college"
        ? originTypeRaw
        : undefined,
    communityScope:
      communityScopeRaw === "internal" || communityScopeRaw === "external"
        ? communityScopeRaw
        : undefined,
    departmentId: getParam(rawParams, "departmentId"),
    status: getParam(rawParams, "status"),
    search: getParam(rawParams, "search"),
  };

  const result = await getBulkDossierPayloads(filters, session);
  if (!result.ok) {
    redirect("/");
  }

  const { dossiers, truncated, limit, collegeSettings } = result.data;
  const baseUrl = await resolveAppBaseUrl();

  const scopeParts: string[] = [];
  if (filters.academicYear) scopeParts.push(`AY ${filters.academicYear}`);
  if (filters.originType) scopeParts.push(filters.originType);
  if (filters.status) scopeParts.push(filters.status.replace(/_/g, " "));
  const scopeLabel = scopeParts.length > 0 ? scopeParts.join(" · ") : "All Records";

  return (
    <div className="min-h-screen bg-white text-zinc-900">
      <PrintControls />

      {/* Cover Header Banner (Screen + First Page) */}
      <div className="max-w-[794px] mx-auto px-6 pt-16 pb-6 border-b border-zinc-200 print:pt-0 print:pb-4 print:px-0">
        <div className="flex flex-wrap items-center justify-between gap-2 no-print mb-4">
          <Link
            href="/reports/summary"
            className="text-xs font-medium text-zinc-600 hover:text-zinc-900"
          >
            ← Back to Summary Register
          </Link>
          <span className="text-xs text-zinc-500 tabular-nums">
            {dossiers.length} dossier{dossiers.length !== 1 ? "s" : ""} ready to print
          </span>
        </div>

        <h1 className="text-lg font-bold text-zinc-950 tracking-tight">
          {collegeSettings.college_name} — Dossier Packet
        </h1>
        <p className="text-xs text-zinc-600 mt-1">
          {scopeLabel} · Use Print / Save as PDF to export all event dossiers in one file.
        </p>

        {truncated && (
          <div className="mt-3 p-3 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-900 no-print">
            Showing the most recent {limit} matching events. Narrow the Academic Year,
            Origin, or Date filters to export the remaining events in separate packets.
          </div>
        )}
      </div>

      {dossiers.length === 0 ? (
        <div className="max-w-[794px] mx-auto px-6 py-16 text-center text-sm text-zinc-500">
          No events match the selected packet filters.
        </div>
      ) : (
        <div>
          {dossiers.map((dossier, idx) => {
            const verifyUrl = dossier.event.reference_number
              ? `${baseUrl}/verify/${dossier.event.reference_number}`
              : `${baseUrl}/verify/${dossier.event.id}`;
            return (
              <div
                key={dossier.event.id}
                className={
                  idx < dossiers.length - 1
                    ? "border-b-4 border-zinc-200 print:border-b-0 print:break-after-page"
                    : ""
                }
              >
                <EventDossier
                  {...dossier}
                  verifyUrl={verifyUrl}
                  hidePrintControls={true}
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
