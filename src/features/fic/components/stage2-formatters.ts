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
