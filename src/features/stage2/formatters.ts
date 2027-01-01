export function formatStage2StatusLabel(status: string): string {
  if (!status) return "Pending";
  return status.charAt(0).toUpperCase() + status.slice(1).toLowerCase();
}

export function getStage2BadgeClass(status: string): string {
  if (status === "approved") {
    return "bg-emerald-50 border-emerald-200/80 text-emerald-700";
  }
  if (status === "rejected") {
    return "bg-rose-50 border-rose-200/80 text-rose-700";
  }
  return "bg-zinc-50 border-zinc-200 text-zinc-600";
}

export function formatEventStatusLabel(
  status: string,
  isEnded = false
): string {
  if (status === "published" && isEnded) {
    return "Ended";
  }
  switch (status) {
    case "pending_executive":
      return "Pending Executive";
    case "pending_stage2":
      return "Pending Stage 2";
    case "pending_report_verification":
      return "Pending Report";
    case "needs_reschedule":
      return "Needs Reschedule";
    case "completed":
      return "Completed";
    case "published":
      return "Published";
    case "rejected":
      return "Declined";
    case "cancelled":
      return "Cancelled";
    default:
      return status.replace(/_/g, " ");
  }
}

export function getEventStatusClass(status: string, isEnded = false): string {
  if (status === "published" && isEnded) {
    return "bg-zinc-100 border-zinc-200/80 text-zinc-600";
  }
  if (status === "published" || status === "completed") {
    return "bg-emerald-50 border-emerald-200/80 text-emerald-700";
  }
  if (status === "rejected" || status === "cancelled") {
    return "bg-rose-50 border-rose-200/80 text-rose-700";
  }
  return "bg-amber-50 border-amber-200/80 text-amber-800";
}
