"use client";

import type { Community } from "@/types/database";
import type {
  Stage2QueueResponse,
  Stage2SummaryResponse,
} from "@/features/stage2/api";
import {
  Stage2Desk,
  type Stage2ExtraTabContext,
} from "@/features/stage2/components/stage2-desk";
import { FicNavSidebar } from "./fic-nav-sidebar";
import { FicCommunitiesView } from "./fic-communities-view";

const getCommunities = (res: Stage2QueueResponse): Community[] =>
  res.scopedCommunities || [];
const getCommunityId = (comm: Community): string => comm.id;
const getCommunitiesCount = (
  summary: Stage2SummaryResponse | null,
  fallback: number
): number => summary?.communities ?? fallback;

function FicCommunitiesTab({
  entities,
  events,
  pendingEvents,
  entityCounts,
  refreshing,
  reloadQueue,
}: Stage2ExtraTabContext<Community>) {
  return (
    <FicCommunitiesView
      communities={entities}
      events={events}
      pendingEvents={pendingEvents}
      entityCounts={entityCounts}
      refreshing={refreshing}
      onRefresh={() => void reloadQueue(true)}
    />
  );
}

export function FicDesk() {
  return (
    <Stage2Desk<"communities", Community>
      scope="fic"
      scopeLabel="FIC"
      entityType="community"
      basePath="/fic"
      extraTabId="communities"
      extraTabLabel="Communities"
      emptyInboxDescription="No community proposals awaiting your Stage 2 sign-off."
      emptyReportsDescription="Submitted post-event reports from your communities will appear here for sign-off."
      detailSignoffLabel="Stage 2 Community Sign-Off required for this proposal"
      detailReportLabel="Closure report awaiting community verification"
      showCommunityBadge
      rejectionTextareaId="fic-rejection-remarks"
      revisionTextareaId="fic-revision-remarks"
      getEntities={getCommunities}
      getEntityId={getCommunityId}
      getEntityCount={getCommunitiesCount}
      renderSidebar={({
        activeTab,
        onTabChange,
        pendingCount,
        reportCount,
        historyCount,
        entityCount,
        mobileDetailView,
      }) => (
        <FicNavSidebar
          activeTab={activeTab}
          onTabChange={onTabChange}
          pendingCount={pendingCount}
          reportCount={reportCount}
          historyCount={historyCount}
          communitiesCount={entityCount}
          mobileDetailView={mobileDetailView}
        />
      )}
      ExtraTab={FicCommunitiesTab}
    />
  );
}
