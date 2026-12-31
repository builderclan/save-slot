import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth";
import { hasSummaryRegisterAccess } from "@/server/reports";
import { SummaryRegister } from "@/features/reports/components/summary-register";

export default async function SummaryRegisterPage() {
  const session = await getCurrentUser();
  if (!session) {
    redirect("/login?returnTo=/reports/summary");
  }
  if (!hasSummaryRegisterAccess(session)) {
    redirect("/");
  }

  return (
    <div className="flex-1 w-full bg-zinc-50/50 print:bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 print:max-w-none print:px-0 print:py-0">
        <SummaryRegister />
      </div>
    </div>
  );
}
