"use client";

import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface AdminPaginationFooterProps {
  loadedCount: number;
  totalCount?: number | null;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  onLoadMore?: () => void;
}

export function AdminPaginationFooter({
  loadedCount,
  totalCount = null,
  hasMore = false,
  isLoadingMore = false,
  onLoadMore,
}: AdminPaginationFooterProps) {
  if (!hasMore && totalCount === null) return null;

  return (
    <div className="px-4 py-3.5 sm:px-6 border-t border-zinc-100 bg-white flex flex-col sm:flex-row items-center justify-between gap-2.5">
      <span className="text-xs text-zinc-500 tabular-nums">
        {totalCount !== null
          ? `Showing ${loadedCount} of ${totalCount}`
          : `Showing ${loadedCount} loaded`}
      </span>
      {hasMore && onLoadMore && (
        <Button
          variant="secondary"
          size="sm"
          onClick={onLoadMore}
          disabled={isLoadingMore}
          leftIcon={
            isLoadingMore ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : undefined
          }
        >
          {isLoadingMore ? "Loading…" : "Load more"}
        </Button>
      )}
    </div>
  );
}
