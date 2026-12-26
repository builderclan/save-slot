import { redirect, notFound } from "next/navigation";
import { getCurrentUser, type AuthSession } from "@/server/auth";
import { getDossierPayload } from "@/server/reports";
import { InternalEventDetailView } from "@/features/events/components/internal-event-detail-view";

interface PageProps {
  params: Promise<{ id: string }>;
}

function getDefaultBackTarget(session: AuthSession): {
  href: string;
  label: string;
} {
  if (session.isPrincipal || session.isVicePrincipal) {
    return { href: "/principal", label: "Principal Desk" };
  }
  if (session.isAdmin) {
    return { href: "/admin?tab=all-events", label: "Admin Console" };
  }
  if (session.isHod || session.isActingHod) {
    return { href: "/hod", label: "HOD Desk" };
  }
  if (session.isFic) {
    return { href: "/fic", label: "FIC Desk" };
  }
  if (session.isLead || session.isStaff) {
    return { href: "/lead", label: "Workspace" };
  }
  return { href: "/", label: "Calendar" };
}

export default async function InternalEventDetailPage({ params }: PageProps) {
  const { id } = await params;
  const session = await getCurrentUser();
  if (!session) {
    redirect(`/login?returnTo=/events/${id}`);
  }

  const result = await getDossierPayload(id, session);
  if (!result.ok) {
    if (result.status === 403) redirect("/");
    notFound();
  }

  const backTarget = getDefaultBackTarget(session);

  return (
    <InternalEventDetailView
      event={result.data.event}
      coordinator={result.data.coordinator ?? null}
      backHref={backTarget.href}
      backLabel={backTarget.label}
    />
  );
}
