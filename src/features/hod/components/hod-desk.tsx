"use client";

import { useCallback, useState } from "react";
import { useAuth } from "@/context/auth-context";
import type { Department } from "@/types/database";
import {
  stage2Api,
  type Stage2QueueResponse,
  type Stage2SummaryResponse,
} from "@/features/stage2/api";
import {
  Stage2Desk,
  type Stage2ExtraTabContext,
} from "@/features/stage2/components/stage2-desk";
import { HodNavSidebar } from "./hod-nav-sidebar";
import { HodDepartmentView } from "./hod-department-view";

const getDepartments = (res: Stage2QueueResponse): Department[] =>
  res.scopedDepartments || [];
const getDepartmentId = (dept: Department): string => dept.id;
const getDepartmentsCount = (
  summary: Stage2SummaryResponse | null,
  fallback: number
): number => summary?.departments ?? fallback;

function HodDepartmentTab({
  entities,
  reloadQueue,
  showNotice,
}: Stage2ExtraTabContext<Department>) {
  const { user, refreshSession } = useAuth();
  const [togglingDeptId, setTogglingDeptId] = useState<string | null>(null);

  const handleToggleActingHod = useCallback(
    async (dept: Department) => {
      try {
        setTogglingDeptId(dept.id);
        const nextState = !dept.is_acting_hod_active;
        await stage2Api.toggleActingHod(dept.id, nextState);
        await Promise.all([reloadQueue(), refreshSession(true)]);
        showNotice(
          nextState
            ? `Acting HOD cover enabled for ${dept.code}.`
            : `Acting HOD cover disabled; primary HOD duties active for ${dept.code}.`
        );
      } catch (err: unknown) {
        showNotice(
          err instanceof Error ? err.message : "Failed to toggle Acting HOD",
          "error"
        );
      } finally {
        setTogglingDeptId(null);
      }
    },
    [reloadQueue, showNotice, refreshSession]
  );

  return (
    <HodDepartmentView
      departments={entities}
      currentUserId={user?.id}
      togglingDeptId={togglingDeptId}
      onToggleActingHod={handleToggleActingHod}
      onNotify={showNotice}
    />
  );
}

export function HodDesk() {
  return (
    <Stage2Desk<"department", Department>
      scope="hod"
      scopeLabel="HOD"
      entityType="department"
      basePath="/hod"
      extraTabId="department"
      extraTabLabel="Department & Team"
      emptyInboxDescription="No departmental or joint proposals awaiting your Stage 2 sign-off."
      emptyReportsDescription="Submitted post-event reports from your department will appear here for sign-off."
      detailSignoffLabel="Stage 2 Department Sign-Off required for this proposal"
      detailReportLabel="Closure report awaiting department verification"
      rejectionTextareaId="hod-rejection-remarks"
      revisionTextareaId="hod-revision-remarks"
      getEntities={getDepartments}
      getEntityId={getDepartmentId}
      getEntityCount={getDepartmentsCount}
      renderSidebar={({
        activeTab,
        onTabChange,
        pendingCount,
        reportCount,
        historyCount,
        entityCount,
        mobileDetailView,
      }) => (
        <HodNavSidebar
          activeTab={activeTab}
          onTabChange={onTabChange}
          pendingCount={pendingCount}
          reportCount={reportCount}
          historyCount={historyCount}
          departmentsCount={entityCount}
          mobileDetailView={mobileDetailView}
        />
      )}
      ExtraTab={HodDepartmentTab}
    />
  );
}
