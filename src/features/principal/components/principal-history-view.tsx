"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import {
  Clock,
  Search,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  X,
  Check,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  UserCheck,
  RotateCcw,
  Loader2,
} from "lucide-react";
import { CampusEvent } from "@/types/database";
import { formatDisplayName } from "@/lib/utils";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import {
  PrincipalHistoryList,
  getInitials,
  getRoleLabel,
  type HistorySortField,
} from "./principal-history-list";

type SortField = HistorySortField;
type SortDirection = "asc" | "desc";

interface PrincipalHistoryViewProps {
  filteredHistoryEvents: CampusEvent[];
  allHistoryEvents?: CampusEvent[];
  historyCounts: { all: number; published: number; rejected: number };
  historyStatusFilter: "all" | "published" | "rejected";
  onStatusFilterChange: (status: "all" | "published" | "rejected") => void;
  historySearch: string;
  onSearchChange: (query: string) => void;
  reviewerFilter?: string;
  onReviewerFilterChange?: (reviewerId: string) => void;
  onSelectEvent: (event: CampusEvent) => void;
  totalCount?: number | null;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  onLoadMore?: () => void;
}

export function PrincipalHistoryView({
  filteredHistoryEvents,
  allHistoryEvents,
  historyCounts,
  historyStatusFilter,
  onStatusFilterChange,
  historySearch,
  onSearchChange,
  reviewerFilter,
  onReviewerFilterChange,
  onSelectEvent,
  totalCount = null,
  hasMore = false,
  isLoadingMore = false,
  onLoadMore,
}: PrincipalHistoryViewProps) {
  // Sorting state
  const [sortField, setSortField] = useState<SortField>("decision_date");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");

  // Reviewer filter state (controlled by parent when server-side pagination is wired)
  const [internalAuthorFilter, setInternalAuthorFilter] = useState<string>("all");
  const authorFilter = reviewerFilter ?? internalAuthorFilter;
  const setAuthorFilter = (next: string) => {
    if (onReviewerFilterChange) onReviewerFilterChange(next);
    else setInternalAuthorFilter(next);
  };
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Pagination state (client-side fallback when server-side pagination isn't wired)
  const isServerPaged = Boolean(onLoadMore);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  // Auto-hide toolbar on scroll down, show on scroll up
  const [toolbarVisible, setToolbarVisible] = useState(true);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const lastScrollY = useRef(0);

  // Handle scroll detection for smooth toolbar slide up / down
  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const currentScrollY = e.currentTarget.scrollTop;
    const diff = currentScrollY - lastScrollY.current;

    // At the very top, always show toolbar
    if (currentScrollY <= 15) {
      setToolbarVisible(true);
      lastScrollY.current = currentScrollY;
      return;
    }

    // Keep toolbar visible while custom dropdown menu is open
    if (isDropdownOpen) {
      lastScrollY.current = currentScrollY;
      return;
    }

    // Scroll delta threshold to avoid jitter
    if (Math.abs(diff) > 8) {
      if (diff > 0) {
        // Scrolling down -> slide up / hide
        setToolbarVisible(false);
      } else {
        // Scrolling up -> slide down / show
        setToolbarVisible(true);
      }
      lastScrollY.current = currentScrollY;
    }
  };

  // Close custom dropdown on click outside or Escape
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsDropdownOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  // Extract distinct reviewers across the full history dataset
  const basePool = allHistoryEvents && allHistoryEvents.length > 0 ? allHistoryEvents : filteredHistoryEvents;
  const availableReviewers = useMemo(() => {
    const map = new Map<string, { id: string; displayName: string; roleLabel: string }>();
    basePool.forEach((e) => {
      if (e.reviewer?.full_name) {
        const id = e.reviewer.id || e.reviewer.full_name;
        if (!map.has(id)) {
          map.set(id, {
            id,
            displayName: formatDisplayName(e.reviewer.full_name),
            roleLabel: getRoleLabel(e.reviewer.role),
          });
        }
      }
    });
    return Array.from(map.values()).sort((a, b) => a.displayName.localeCompare(b.displayName));
  }, [basePool]);

  // Selected reviewer display label
  const selectedReviewerLabel = useMemo(() => {
    if (authorFilter === "all") return "All Reviewers";
    const found = availableReviewers.find((r) => r.id === authorFilter);
    return found ? found.displayName : "All Reviewers";
  }, [authorFilter, availableReviewers]);

  // Apply Author Filter
  const authorFilteredEvents = useMemo(() => {
    if (authorFilter === "all") return filteredHistoryEvents;
    return filteredHistoryEvents.filter((ev) => {
      const revId = ev.reviewer?.id || ev.reviewer?.full_name;
      return revId === authorFilter;
    });
  }, [filteredHistoryEvents, authorFilter]);

  // Apply Sorting
  const sortedEvents = useMemo(() => {
    return [...authorFilteredEvents].sort((a, b) => {
      let comparison = 0;
      switch (sortField) {
        case "decision_date": {
          const timeA = new Date(a.updated_at || a.created_at || a.start_time).getTime();
          const timeB = new Date(b.updated_at || b.created_at || b.start_time).getTime();
          comparison = timeA - timeB;
          break;
        }
        case "scheduled": {
          const timeA = new Date(a.start_time).getTime();
          const timeB = new Date(b.start_time).getTime();
          comparison = timeA - timeB;
          break;
        }
        case "title": {
          comparison = a.title.localeCompare(b.title);
          break;
        }
        case "club": {
          const clubA = a.community?.name || "";
          const clubB = b.community?.name || "";
          comparison = clubA.localeCompare(clubB);
          break;
        }
        case "verdict": {
          comparison = a.status.localeCompare(b.status);
          break;
        }
        case "reviewer": {
          const nameA = formatDisplayName(a.reviewer?.full_name) || "";
          const nameB = formatDisplayName(b.reviewer?.full_name) || "";
          comparison = nameA.localeCompare(nameB);
          break;
        }
      }
      return sortDirection === "asc" ? comparison : -comparison;
    });
  }, [authorFilteredEvents, sortField, sortDirection]);

  // Pagination calculation
  const totalRecords = sortedEvents.length;
  const isAllPages = isServerPaged || pageSize === 0;
  const totalPages = isAllPages ? 1 : Math.max(1, Math.ceil(totalRecords / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedEvents = useMemo(() => {
    if (isAllPages) return sortedEvents;
    const startIndex = (safeCurrentPage - 1) * pageSize;
    return sortedEvents.slice(startIndex, startIndex + pageSize);
  }, [sortedEvents, safeCurrentPage, pageSize, isAllPages]);

  const startRecord = totalRecords === 0 ? 0 : isAllPages ? 1 : (safeCurrentPage - 1) * pageSize + 1;
  const endRecord = isAllPages ? totalRecords : Math.min(safeCurrentPage * pageSize, totalRecords);

  // Toggle sort direction or change column
  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDirection(field === "decision_date" || field === "scheduled" ? "desc" : "asc");
    }
    setCurrentPage(1);
  };

  const handleResetFilters = () => {
    onStatusFilterChange("all");
    onSearchChange("");
    setAuthorFilter("all");
    setSortField("decision_date");
    setSortDirection("desc");
    setCurrentPage(1);
  };

  const hasActiveFilters =
    historyStatusFilter !== "all" || Boolean(historySearch) || authorFilter !== "all";

  const statusOptions = useMemo(() => {
    if (isServerPaged && hasMore) {
      return [
        { value: "all", label: "All Outcomes" },
        { value: "published", label: "Approved" },
        { value: "rejected", label: "Declined" },
      ];
    }
    return [
      { value: "all", label: `All Outcomes (${historyCounts.all})` },
      { value: "published", label: `Approved (${historyCounts.published})` },
      { value: "rejected", label: `Declined (${historyCounts.rejected})` },
    ];
  }, [historyCounts, isServerPaged, hasMore]);

  // Header Sort Icon helper
  const renderSortIndicator = (field: SortField) => {
    if (sortField === field) {
      return sortDirection === "asc" ? (
        <ArrowUp className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
      ) : (
        <ArrowDown className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
      );
    }
    return (
      <ArrowUpDown className="w-3.5 h-3.5 text-zinc-300 opacity-0 group-hover/th:opacity-100 transition-opacity shrink-0" />
    );
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-white relative">
      {/* Scrollable Container with onScroll listener */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto overflow-x-hidden"
      >
        {/* Sticky Single-Row Header Toolbar: Slides up on scroll down, slides down on scroll up */}
        <div
          className={`sticky top-0 z-30 transition-transform duration-300 ease-out border-b border-zinc-200/80 bg-white/95 backdrop-blur-md px-4 sm:px-6 lg:px-10 py-3 ${
            toolbarVisible ? "translate-y-0" : "-translate-y-full"
          }`}
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 shrink-0">
              <h3 className="text-sm font-semibold text-zinc-900">
                Decision History
              </h3>
              <span
                role="status"
                aria-atomic="true"
                className="text-xs px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 font-medium tabular-nums border border-zinc-200/60"
              >
                {!hasActiveFilters && totalCount !== null ? totalCount : totalRecords}
              </span>
              {hasActiveFilters && (
                <span className="inline-flex items-center text-xs font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200/60">
                  Filtered
                </span>
              )}
            </div>

            {/* Single-Row Toolbar Controls */}
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full lg:w-auto min-w-0">
              <div className="w-40 shrink-0">
                <Select
                  value={historyStatusFilter}
                  onChange={(val) => {
                    onStatusFilterChange(val as "all" | "published" | "rejected");
                    setCurrentPage(1);
                  }}
                  options={statusOptions}
                  size="sm"
                  aria-label="Filter decisions by outcome"
                />
              </div>

              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 flex-1 sm:flex-initial min-w-0 w-full sm:w-auto">
                {/* Custom Reviewer Dropdown UI */}
                {availableReviewers.length > 0 && (
                  <div ref={dropdownRef} className="relative shrink-0 flex-1 sm:flex-initial">
                    <button
                      type="button"
                      onClick={() => setIsDropdownOpen((prev) => !prev)}
                      className={`w-full sm:w-auto h-8 pl-3 pr-2.5 rounded-xl border text-xs font-medium inline-flex items-center justify-between gap-2 cursor-pointer transition-all shadow-2xs ${
                        isDropdownOpen
                          ? "border-zinc-900 bg-white text-zinc-900 ring-2 ring-zinc-900/10"
                          : "border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700"
                      }`}
                    >
                      <div className="flex items-center gap-1.5 truncate">
                        <UserCheck className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                        <span className="truncate max-w-[120px]">{selectedReviewerLabel}</span>
                      </div>
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-zinc-400 shrink-0 transition-transform duration-200 ${
                          isDropdownOpen ? "rotate-180 text-zinc-700" : ""
                        }`}
                      />
                    </button>

                    {/* Popover Menu */}
                    {isDropdownOpen && (
                      <div className="absolute left-0 top-full mt-1.5 w-60 z-50 rounded-2xl bg-white border border-zinc-200/90 shadow-xl shadow-zinc-900/10 p-1.5 animate-in fade-in-0 zoom-in-95 duration-100">
                        <div className="px-2 py-1 text-[10px] font-bold text-zinc-400 uppercase tracking-wider">
                          Filter by Decision Author
                        </div>
                        <div className="space-y-0.5 mt-0.5 max-h-56 overflow-y-auto">
                          {/* All Reviewers Option */}
                          <button
                            type="button"
                            onClick={() => {
                              setAuthorFilter("all");
                              setCurrentPage(1);
                              setIsDropdownOpen(false);
                            }}
                            className={`w-full text-left px-2.5 py-1.5 rounded-xl text-xs font-medium flex items-center justify-between transition-colors cursor-pointer ${
                              authorFilter === "all"
                                ? "bg-zinc-900 text-white font-semibold"
                                : "text-zinc-700 hover:bg-zinc-100"
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <div
                                className={`w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-bold ${
                                  authorFilter === "all"
                                    ? "bg-white/20 text-white"
                                    : "bg-zinc-100 text-zinc-600"
                                }`}
                              >
                                All
                              </div>
                              <span>All Reviewers</span>
                            </div>
                            {authorFilter === "all" && <Check className="w-3.5 h-3.5 text-white shrink-0" />}
                          </button>

                          {/* Distinct Reviewers Options */}
                          {availableReviewers.map((rev) => {
                            const isSelected = authorFilter === rev.id;
                            return (
                              <button
                                key={rev.id}
                                type="button"
                                onClick={() => {
                                  setAuthorFilter(rev.id);
                                  setCurrentPage(1);
                                  setIsDropdownOpen(false);
                                }}
                                className={`w-full text-left px-2.5 py-1.5 rounded-xl text-xs font-medium flex items-center justify-between transition-colors cursor-pointer ${
                                  isSelected
                                    ? "bg-zinc-900 text-white font-semibold"
                                    : "text-zinc-700 hover:bg-zinc-100"
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <div
                                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-bold shrink-0 ${
                                      isSelected
                                        ? "bg-white/20 text-white"
                                        : "bg-zinc-100 text-zinc-700 border border-zinc-200"
                                    }`}
                                  >
                                    {getInitials(rev.displayName)}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="truncate text-xs leading-snug">{rev.displayName}</div>
                                    <div
                                      className={`text-[10px] leading-tight ${
                                        isSelected ? "text-zinc-300" : "text-zinc-400"
                                      }`}
                                    >
                                      {rev.roleLabel}
                                    </div>
                                  </div>
                                </div>
                                {isSelected && <Check className="w-3.5 h-3.5 text-white shrink-0 ml-1.5" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Search Input */}
                <div className="relative w-full sm:w-44 md:w-52 shrink-0 sm:shrink">
                  <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    aria-label="Search decision history"
                    value={historySearch}
                    onChange={(e) => {
                      onSearchChange(e.target.value);
                      setCurrentPage(1);
                    }}
                    placeholder="Search..."
                    className="w-full pl-8 pr-7 py-1 rounded-xl border border-zinc-200/90 bg-zinc-50/60 text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:bg-white focus:border-zinc-400 transition-colors h-8"
                  />
                  {historySearch && (
                    <button
                      type="button"
                      aria-label="Clear search"
                      onClick={() => {
                        onSearchChange("");
                        setCurrentPage(1);
                      }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 p-0.5 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {/* Reset Filters Shortcut */}
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    title="Reset all filters"
                    className="h-8 px-2.5 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-600 hover:text-zinc-900 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors shrink-0 shadow-2xs active:scale-[0.98]"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span className="hidden lg:inline">Reset</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Content Area */}
        <div>
          {totalRecords === 0 ? (
            <div className="text-center py-16 px-6">
              <Clock className="w-9 h-9 text-zinc-300 mx-auto mb-2.5" />
              <p className="text-sm font-semibold text-zinc-800">No decision records found</p>
              <p className="text-xs text-zinc-500 mt-1 max-w-sm mx-auto">
                {hasActiveFilters
                  ? "No past decisions matched your active search, reviewer, or verdict filter."
                  : "No recorded executive decisions yet."}
              </p>
              {(hasActiveFilters || (isServerPaged && hasMore && onLoadMore)) && (
                <div className="mt-3.5 flex items-center justify-center gap-2 flex-wrap">
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-900 text-white text-xs font-semibold hover:bg-black transition-colors cursor-pointer active:scale-95"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Clear All Filters
                    </button>
                  )}
                  {isServerPaged && hasMore && onLoadMore && (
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
              )}
            </div>
          ) : (
            <div className="flex flex-col">
              <PrincipalHistoryList
                events={paginatedEvents}
                onSelectEvent={onSelectEvent}
                onSort={handleSort}
                renderSortIndicator={renderSortIndicator}
              />

              {/* Bottom Pagination & Records Counter Bar */}
              <div className="px-4 sm:px-6 lg:px-10 py-3 border-t border-zinc-200/80 bg-white flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs text-zinc-600">
                <div className="flex items-center gap-2">
                  {isServerPaged ? (
                    <span>
                      {!hasActiveFilters && totalCount !== null ? (
                        <>
                          Showing <strong className="text-zinc-900 font-semibold">{totalRecords}</strong> of{" "}
                          <strong className="text-zinc-900 font-semibold">{totalCount}</strong> decisions
                        </>
                      ) : (
                        <>
                          Showing <strong className="text-zinc-900 font-semibold">{totalRecords}</strong> loaded
                        </>
                      )}
                    </span>
                  ) : (
                    <>
                      <span>
                        Showing <strong className="text-zinc-900 font-semibold">{startRecord}</strong> to{" "}
                        <strong className="text-zinc-900 font-semibold">{endRecord}</strong> of{" "}
                        <strong className="text-zinc-900 font-semibold">{totalRecords}</strong> decisions
                      </span>
                      <span className="text-zinc-300">•</span>
                      <div className="inline-flex items-center gap-1.5">
                        <span className="text-xs text-zinc-400">Rows:</span>
                        <select
                          value={pageSize}
                          onChange={(e) => {
                            setPageSize(Number(e.target.value));
                            setCurrentPage(1);
                          }}
                          aria-label="Records per page"
                          className="h-7 px-2 rounded-lg border border-zinc-200 bg-white text-xs font-medium text-zinc-700 cursor-pointer focus:outline-none focus:border-zinc-400"
                        >
                          <option value={10}>10</option>
                          <option value={25}>25</option>
                          <option value={50}>50</option>
                          <option value={0}>All</option>
                        </select>
                      </div>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {!isAllPages && totalPages > 1 && (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                        disabled={safeCurrentPage <= 1}
                        className="p-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 disabled:opacity-40 disabled:pointer-events-none text-zinc-600 transition-colors cursor-pointer"
                        aria-label="Previous page"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>

                      <span className="px-2 text-xs font-medium text-zinc-700">
                        Page {safeCurrentPage} of {totalPages}
                      </span>

                      <button
                        type="button"
                        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                        disabled={safeCurrentPage >= totalPages}
                        className="p-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 disabled:opacity-40 disabled:pointer-events-none text-zinc-600 transition-colors cursor-pointer"
                        aria-label="Next page"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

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
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
