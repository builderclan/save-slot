"use client";

import {
  format,
  isSameMonth,
  parseISO,
  startOfWeek,
  endOfWeek,
  startOfDay,
  endOfDay,
} from "date-fns";
import { useEffect, useMemo, useRef, Suspense } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import {
  Search,
  Plus,
  X,
  Filter,
  SlidersHorizontal,
  Calendar as CalendarIcon,
  CalendarDays,
  LayoutGrid,
} from "lucide-react";
import { CampusEvent, Department, Venue, EventCategory } from "@/types/database";
import { Button } from "@/components/ui";
import { MiniCalendar } from "./mini-calendar";
import { SidebarCategoryFilter } from "./sidebar-category-filter";
import { SidebarHorizonFilter } from "./sidebar-horizon-filter";
import { SidebarOriginFilter } from "./sidebar-origin-filter";
import { DesktopFilterBar } from "./desktop-filter-bar";
import { MonthView } from "./month-view";
import { BoardAgendaView } from "./board-agenda-view";

const WeekView = dynamic(() => import("./week-view").then((m) => m.WeekView));
const EventDetailModal = dynamic(
  () => import("./event-detail-modal").then((m) => m.EventDetailModal),
  { ssr: false }
);
const ProposeEventModal = dynamic(
  () => import("@/features/lead/components/propose-event-modal").then((m) => m.ProposeEventModal),
  { ssr: false }
);
import {
  useNoticeBoard,
  NOTICE_BOARD_CATEGORIES as CATEGORIES,
  type UserSessionState,
} from "../hooks/use-notice-board";

export { type UserSessionState };

function EventDeepLinkHandler({
  events,
  onSelectEvent,
}: {
  events: CampusEvent[];
  onSelectEvent: (ev: CampusEvent) => void;
}) {
  const searchParams = useSearchParams();
  const eventId = searchParams.get("event");

  useEffect(() => {
    if (eventId && events.length > 0) {
      const match = events.find((e) => e.id === eventId);
      if (match) {
        onSelectEvent(match);
      }
    }
  }, [eventId, events, onSelectEvent]);

  return null;
}

interface NoticeBoardClientProps {
  initialEvents: CampusEvent[];
  initialVenues: Venue[];
  initialDepartments?: Department[];
  initialUserSession?: UserSessionState | null;
}

export function NoticeBoardClient({
  initialEvents,
  initialVenues,
  initialDepartments = [],
  initialUserSession = null,
}: NoticeBoardClientProps) {
  const {
    events,
    venues,
    departments,
    loading,
    error,
    loadData,
    activeDate,
    setActiveDate,
    viewMode,
    setViewMode,
    search,
    setSearch,
    selectedCategories,
    setSelectedCategories,
    selectedHorizon,
    setSelectedHorizon,
    selectedOrigin,
    setSelectedOrigin,
    selectedDepartmentId,
    setSelectedDepartmentId,
    mobileFiltersOpen,
    setMobileFiltersOpen,
    toggleCategory,
    selectAllCategories,
    clearCategories,
    filteredEvents,
    hasActiveFilters,
    handleResetFilters,
    selectedEvent,
    setSelectedEvent,
    handleCloseDetailModal,
    isProposeOpen,
    setIsProposeOpen,
    handleCreateEventClick,
    activeUser,
    isPrivileged,
  } = useNoticeBoard({
    initialEvents,
    initialVenues,
    initialDepartments,
    initialUserSession,
  });

  const mobileFiltersTriggerRef = useRef<HTMLButtonElement | null>(null);
  const mobileFiltersModalRef = useRef<HTMLDivElement | null>(null);

  // Keyboard accessibility and focus trap for mobile filter bottom sheet
  useEffect(() => {
    if (!mobileFiltersOpen) return;

    const previousActiveElement = document.activeElement as HTMLElement | null;

    const focusTimer = setTimeout(() => {
      if (mobileFiltersModalRef.current) {
        const firstFocusable = mobileFiltersModalRef.current.querySelector<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        firstFocusable?.focus();
      }
    }, 50);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setMobileFiltersOpen(false);
        return;
      }

      if (e.key === "Tab" && mobileFiltersModalRef.current) {
        const focusables = Array.from(
          mobileFiltersModalRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );

        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];

        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    const triggerEl = mobileFiltersTriggerRef.current;
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener("keydown", handleKeyDown);
      if (previousActiveElement && typeof previousActiveElement.focus === "function") {
        previousActiveElement.focus();
      } else if (triggerEl) {
        triggerEl.focus();
      }
    };
  }, [mobileFiltersOpen, setMobileFiltersOpen]);

  // Memoize live category counts across all loaded events
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const cat of CATEGORIES) {
      counts[cat] = 0;
    }
    for (const ev of events) {
      if (counts[ev.category] !== undefined) {
        counts[ev.category]++;
      }
    }
    return counts;
  }, [events]);

  const handleSelectOnlyCategory = (cat: EventCategory) => {
    setSelectedCategories([cat]);
  };

  const hasCategoryFilter = selectedCategories.length !== CATEGORIES.length;
  const activeFilterCount =
    (hasCategoryFilter ? 1 : 0) +
    (selectedOrigin !== "all" ? 1 : 0) +
    (selectedDepartmentId !== "all" ? 1 : 0) +
    (selectedHorizon !== "all" ? 1 : 0) +
    (search.trim() ? 1 : 0);

  return (
    <div className="calendar-shell w-full flex-1 flex flex-col bg-white min-h-0 relative">
      {/* Mobile Secondary Bar (Visible only on < lg) */}
      <div className="lg:hidden border-b border-zinc-200/80 bg-white shrink-0">
        {/* On mobile (< md), show the dedicated View Switcher */}
        <div className="md:hidden px-3 pt-2 pb-2 border-b border-zinc-100 bg-zinc-50/60">
          <div
            role="tablist"
            aria-label="Mobile calendar view switcher"
            className="grid grid-cols-3 p-1 rounded-xl bg-zinc-100/90 border border-zinc-200/80 gap-1 text-xs shadow-2xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "month"}
              onClick={() => setViewMode("month")}
              className={`h-8 rounded-lg font-medium transition-colors flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/35 ${
                viewMode === "month"
                  ? "bg-white text-zinc-900 font-semibold shadow-xs"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              <CalendarIcon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Month</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "week"}
              onClick={() => setViewMode("week")}
              className={`h-8 rounded-lg font-medium transition-colors flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/35 ${
                viewMode === "week"
                  ? "bg-white text-zinc-900 font-semibold shadow-xs"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Week</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "cards"}
              onClick={() => setViewMode("cards")}
              className={`h-8 rounded-lg font-medium transition-colors flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/35 ${
                viewMode === "cards"
                  ? "bg-white text-zinc-900 font-semibold shadow-xs"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Board</span>
            </button>
          </div>
        </div>

        {/* Search & Filters Row */}
        <div className="px-3 py-2 flex items-center justify-between gap-2 bg-white">
          <div className="relative flex-1 min-w-0">
            <Search
              aria-hidden="true"
              className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400 pointer-events-none"
            />
            <input
              id="mobile-calendar-search"
              name="search"
              type="text"
              autoComplete="off"
              aria-label="Search events"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search events…"
              className="w-full h-9 pl-8.5 pr-8 rounded-xl bg-zinc-50/80 border border-zinc-200/90 text-xs text-zinc-900 placeholder-zinc-500 focus-visible:bg-white focus-visible:outline-none focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/15 shadow-2xs transition-colors"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 p-1 rounded cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {isPrivileged && (
            <button
              type="button"
              onClick={handleCreateEventClick}
              aria-label="Create event"
              className="h-9 px-3 rounded-xl border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100/70 text-indigo-700 text-xs font-semibold flex items-center gap-1.5 shadow-2xs shrink-0 cursor-pointer active:scale-95 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
              <span className="hidden sm:inline">Create</span>
            </button>
          )}

          <button
            ref={mobileFiltersTriggerRef}
            type="button"
            aria-expanded={mobileFiltersOpen}
            aria-controls="mobile-filter-sheet"
            onClick={() => setMobileFiltersOpen((prev) => !prev)}
            className={`h-9 px-3 rounded-xl border text-xs font-medium flex items-center gap-1.5 shadow-2xs shrink-0 cursor-pointer transition-colors active:scale-95 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/35 ${
              activeFilterCount > 0
                ? "border-indigo-200 bg-indigo-50/70 text-indigo-700 font-semibold"
                : "border-zinc-200/90 bg-white text-zinc-700 hover:bg-zinc-50"
            }`}
          >
            <Filter className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Filters</span>
            {activeFilterCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono font-semibold bg-indigo-600 text-white leading-tight">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* ============================================================== */}
      {/* DESKTOP SLIM FILTER BAR (Visible only on lg+) */}
      {/* ============================================================== */}
      <DesktopFilterBar
        search={search}
        onChangeSearch={setSearch}
        categories={CATEGORIES}
        selectedCategories={selectedCategories as EventCategory[]}
        onToggleCategory={toggleCategory as (cat: EventCategory) => void}
        onSelectAllCategories={selectAllCategories}
        onClearCategories={clearCategories}
        onSelectOnlyCategory={handleSelectOnlyCategory}
        categoryCounts={categoryCounts}
        selectedOrigin={selectedOrigin}
        onChangeOrigin={setSelectedOrigin}
        selectedDepartmentId={selectedDepartmentId}
        onChangeDepartmentId={setSelectedDepartmentId}
        departments={departments}
        selectedHorizon={selectedHorizon}
        onChangeHorizon={setSelectedHorizon}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={handleResetFilters}
        filteredCount={filteredEvents.length}
        countLabel={
          viewMode === "month"
            ? `${filteredEvents.filter((ev) => ev.start_time && isSameMonth(typeof ev.start_time === "string" ? parseISO(ev.start_time) : new Date(ev.start_time), activeDate)).length} in ${format(activeDate, "MMM")}`
            : viewMode === "week"
            ? (() => {
                const weekStart = startOfDay(startOfWeek(activeDate));
                const weekEnd = endOfDay(endOfWeek(activeDate));
                const count = filteredEvents.filter((ev) => {
                  if (!ev.start_time) return false;
                  const evStart = typeof ev.start_time === "string" ? parseISO(ev.start_time) : new Date(ev.start_time);
                  const evEnd = ev.end_time
                    ? typeof ev.end_time === "string" ? parseISO(ev.end_time) : new Date(ev.end_time)
                    : new Date(evStart.getTime() + 60 * 60_000);
                  return evEnd > weekStart && evStart < weekEnd;
                }).length;
                return `${count} in week of ${format(weekStart, "MMM d")}`;
              })()
            : undefined
        }
        showCount={viewMode !== "cards"}
        showHorizonFilter={viewMode !== "month"}
        isPrivileged={isPrivileged}
        onCreateEventClick={handleCreateEventClick}
      />

      {/* ============================================================== */}
      {/* MOBILE FILTER BOTTOM SHEET (< lg) */}
      {/* ============================================================== */}
      {mobileFiltersOpen && (
        <div
          className="fixed inset-0 z-50 bg-zinc-950/45 backdrop-blur-xs flex flex-col justify-end lg:hidden animate-in fade-in duration-150"
          onClick={() => setMobileFiltersOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Filter events"
        >
          <div
            ref={mobileFiltersModalRef}
            id="mobile-filter-sheet"
            className="bg-white rounded-t-2xl border-t border-zinc-200/90 shadow-2xl max-h-[85vh] flex flex-col animate-in slide-in-from-bottom duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drag Handle */}
            <div className="w-10 h-1 bg-zinc-300 rounded-full mx-auto my-2.5 shrink-0" />

            {/* Header */}
            <div className="flex items-center justify-between px-5 pb-3 border-b border-zinc-100 shrink-0">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-zinc-700" />
                <h3 className="font-semibold text-sm text-zinc-900">Filter Events</h3>
                {activeFilterCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono font-semibold bg-zinc-900 text-white">
                    {activeFilterCount}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition-colors"
                aria-label="Close filters"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Content */}
            <div className="p-5 space-y-5 overflow-y-auto min-h-0 flex-1">
              {/* Origin & Department */}
              <SidebarOriginFilter
                selectedOrigin={selectedOrigin}
                onChangeOrigin={setSelectedOrigin}
                selectedDepartmentId={selectedDepartmentId}
                onChangeDepartmentId={setSelectedDepartmentId}
                departments={departments}
                idPrefix="mobile"
              />

              {/* Time Horizon */}
              <SidebarHorizonFilter
                selectedHorizon={selectedHorizon}
                onChangeHorizon={setSelectedHorizon}
              />

              {/* Categories */}
              <SidebarCategoryFilter
                categories={CATEGORIES}
                selectedCategories={selectedCategories as EventCategory[]}
                onToggleCategory={toggleCategory as (cat: EventCategory) => void}
                onSelectAll={selectAllCategories}
                onClear={clearCategories}
                onSelectOnly={handleSelectOnlyCategory}
                categoryCounts={categoryCounts}
              />

              {/* Mini Calendar Picker */}
              <div className="pt-2 border-t border-zinc-100">
                <span className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wider block mb-2 px-0.5">
                  Jump to Date
                </span>
                <div className="p-3 bg-zinc-50/70 border border-zinc-200/80 rounded-xl">
                  <MiniCalendar
                    currentDate={activeDate}
                    onSelectDate={(newDate) => {
                      setActiveDate(newDate);
                      setMobileFiltersOpen(false);
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Sticky Footer Action Bar */}
            <div className="p-4 border-t border-zinc-100 bg-zinc-50/70 flex items-center gap-2.5 shrink-0">
              <Button
                variant="secondary"
                size="md"
                onClick={handleResetFilters}
                disabled={!hasActiveFilters}
                className="flex-1"
              >
                Reset
              </Button>
              <Button
                variant="primary"
                size="md"
                onClick={() => setMobileFiltersOpen(false)}
                className="flex-1"
              >
                Show {filteredEvents.length} Events
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MAIN CALENDAR SECTION (Month/Week/Board Views) */}
      {/* ============================================================== */}
      <section className="flex-1 flex flex-col min-w-0 min-h-0 bg-white overflow-y-auto lg:overflow-hidden">
        <div
          className={`flex-1 flex flex-col min-h-0 bg-white ${
            viewMode === "cards"
              ? "overflow-y-auto"
              : "overflow-y-auto lg:overflow-hidden"
          }`}
        >
          {loading ? (
            <div className="p-16 text-center" role="status" aria-live="polite">
              <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
              <p className="text-xs text-zinc-500">Loading campus calendar…</p>
            </div>
          ) : error ? (
            <div className="p-8 m-6 text-center rounded-2xl border border-rose-200 bg-rose-50 text-rose-800">
              <p className="text-sm font-medium">{error}</p>
            </div>
          ) : filteredEvents.length === 0 && hasActiveFilters ? (
            <div className="px-4 py-10 text-center">
              <div className="w-12 h-12 rounded-full bg-zinc-100 text-zinc-500 flex items-center justify-center mx-auto mb-3">
                <Search className="w-5 h-5" />
              </div>
              <h3 className="text-base font-semibold text-zinc-900 mb-1">
                No events match your filters
              </h3>
              <p className="text-xs text-zinc-500 max-w-sm mx-auto mb-4">
                Try adjusting your search terms or filters to see more events.
              </p>
              <Button
                variant="secondary"
                size="sm"
                onClick={handleResetFilters}
              >
                Reset Filters
              </Button>
            </div>
          ) : viewMode === "cards" && filteredEvents.length === 0 ? (
            <div className="text-center py-24 p-8 my-auto">
              <div className="w-12 h-12 rounded-full bg-zinc-100 text-zinc-400 flex items-center justify-center mx-auto mb-3">
                <Search className="w-5 h-5" />
              </div>
              <h3 className="text-base font-semibold text-zinc-900 mb-1">
                No campus events scheduled
              </h3>
              <p className="text-xs text-zinc-500 max-w-sm mx-auto mb-4">
                Check back later or switch to Month view to explore the calendar.
              </p>
            </div>
          ) : (
            <>
              {viewMode === "month" && (
                <MonthView
                  events={filteredEvents}
                  onSelectEvent={(ev) => setSelectedEvent(ev)}
                  currentDate={activeDate}
                  onDateChange={(newDate) => setActiveDate(newDate)}
                />
              )}

              {viewMode === "week" && (
                <WeekView
                  events={filteredEvents}
                  onSelectEvent={(ev) => setSelectedEvent(ev)}
                  currentDate={activeDate}
                  onDateChange={(newDate) => setActiveDate(newDate)}
                />
              )}

              {viewMode === "cards" && (
                <BoardAgendaView
                  events={filteredEvents}
                  onSelectEvent={(ev) => setSelectedEvent(ev)}
                  hasActiveFilters={hasActiveFilters}
                  onResetFilters={handleResetFilters}
                />
              )}
            </>
          )}
        </div>
      </section>

      {/* Deep Link URL Handler */}
      <Suspense fallback={null}>
        <EventDeepLinkHandler
          events={events}
          onSelectEvent={setSelectedEvent}
        />
      </Suspense>

      {/* Event Detail Modal */}
      {selectedEvent && (
        <EventDetailModal
          event={selectedEvent}
          onClose={handleCloseDetailModal}
        />
      )}

      {/* Proposal Modal for Community Leads */}
      {isProposeOpen && (
        <ProposeEventModal
          venues={venues}
          communityId={activeUser?.leadCommunities?.[0]?.id}
          communityName={activeUser?.leadCommunities?.[0]?.name}
          onClose={() => setIsProposeOpen(false)}
          onSuccess={() => {
            setIsProposeOpen(false);
            loadData();
          }}
        />
      )}
    </div>
  );
}
