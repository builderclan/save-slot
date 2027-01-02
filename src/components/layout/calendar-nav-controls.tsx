"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Calendar as CalendarIcon,
  CalendarDays,
  LayoutGrid,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  GraduationCap,
  Shield,
  Building2,
  UserCheck,
} from "lucide-react";
import { format, startOfWeek, endOfWeek, isSameMonth, isSameYear } from "date-fns";
import { useCalendar } from "@/context/calendar-context";
import type { AuthUser } from "@/context/auth-context";
import { MiniCalendar } from "@/features/events/components/mini-calendar";

function getDateHeading(
  date: Date,
  viewMode: "month" | "week" | "cards",
  isShort: boolean
): string {
  if (viewMode === "week") {
    const start = startOfWeek(date);
    const end = endOfWeek(date);
    if (isSameMonth(start, end)) {
      return isShort
        ? `${format(start, "MMM d")}–${format(end, "d")}`
        : `${format(start, "MMM d")} – ${format(end, "d, yyyy")}`;
    }
    if (isSameYear(start, end)) {
      return isShort
        ? `${format(start, "MMM d")}–${format(end, "MMM d")}`
        : `${format(start, "MMM d")} – ${format(end, "MMM d, yyyy")}`;
    }
    return isShort
      ? `${format(start, "MMM d")}–${format(end, "MMM d")}`
      : `${format(start, "MMM d, yyyy")} – ${format(end, "MMM d, yyyy")}`;
  }
  return format(date, isShort ? "MMM yyyy" : "MMMM yyyy");
}

/**
 * Calendar Date Controls (Active month heading, Prev/Next navigation, Today button)
 * Rendered on the left side of the Navbar when on the calendar home page.
 */
export function CalendarDateControls() {
  const calendar = useCalendar();
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pickerOpen) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPickerOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [pickerOpen]);

  if (!calendar) return null;

  return (
    <div className="flex items-center gap-0.5 sm:gap-1.5 lg:gap-2 border-l border-zinc-200/80 pl-1.5 sm:pl-2.5 lg:pl-3 min-w-0">
      <div className="relative min-w-0 sm:shrink-0 order-1 sm:order-3 sm:ml-1" ref={pickerRef}>
        <button
          type="button"
          onClick={() => setPickerOpen((prev) => !prev)}
          aria-expanded={pickerOpen}
          aria-haspopup="dialog"
          title="Jump to date"
          className="inline-flex items-center gap-0.5 sm:gap-1 px-1 sm:px-1.5 py-1 -ml-0.5 sm:ml-0 rounded-lg hover:bg-zinc-100/80 transition-colors cursor-pointer whitespace-nowrap max-w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/35"
        >
          <h2 className="text-[13px] sm:text-base font-semibold text-zinc-900 tracking-tight tabular-nums select-none whitespace-nowrap">
            <span className="2xl:hidden">
              {getDateHeading(calendar.activeDate, calendar.viewMode, true)}
            </span>
            <span className="hidden 2xl:inline">
              {getDateHeading(calendar.activeDate, calendar.viewMode, false)}
            </span>
          </h2>
          <ChevronDown
            aria-hidden="true"
            className={`w-3.5 h-3.5 text-zinc-400 shrink-0 transition-transform duration-150 ${
              pickerOpen ? "rotate-180 text-zinc-600" : ""
            }`}
          />
        </button>

        {pickerOpen && (
          <div
            role="dialog"
            aria-label="Jump to date"
            className="absolute left-0 top-full mt-2 w-64 p-3 rounded-xl border border-zinc-200/90 bg-white shadow-xl z-50 animate-in fade-in zoom-in-95 duration-150"
          >
            <MiniCalendar
              currentDate={calendar.activeDate}
              onSelectDate={(newDate) => {
                calendar.setActiveDate(newDate);
                setPickerOpen(false);
              }}
            />
          </div>
        )}
      </div>

      <div className="flex items-center shrink-0 order-2">
        <button
          type="button"
          onClick={calendar.handlePrev}
          className="h-7 w-6 sm:h-8 sm:w-8 rounded-lg flex items-center justify-center text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 transition-colors cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/35"
          aria-label={calendar.viewMode === "week" ? "Previous week" : "Previous month"}
        >
          <ChevronLeft className="w-4 h-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={calendar.handleNext}
          className="h-7 w-6 sm:h-8 sm:w-8 rounded-lg flex items-center justify-center text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 transition-colors cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/35"
          aria-label={calendar.viewMode === "week" ? "Next week" : "Next month"}
        >
          <ChevronRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <button
        type="button"
        onClick={calendar.handleToday}
        className="order-3 sm:order-1 h-7 sm:h-8 px-1.5 sm:px-3 rounded-lg border border-zinc-200/90 bg-white hover:bg-zinc-50 text-[11px] sm:text-xs font-medium text-zinc-700 transition-colors cursor-pointer shadow-2xs active:scale-[0.98] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/35"
      >
        Today
      </button>
    </div>
  );
}

/**
 * Calendar View Switcher (Month / Week / Board) + Workspace Shortcuts
 * Rendered in the center of the Navbar when on the calendar home page.
 */
export function CalendarViewSwitcher({ user }: { user: AuthUser | null }) {
  const calendar = useCalendar();
  const groupRef = useRef<HTMLDivElement>(null);
  const monthRef = useRef<HTMLButtonElement>(null);
  const weekRef = useRef<HTMLButtonElement>(null);
  const cardsRef = useRef<HTMLButtonElement>(null);
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null);

  const viewMode = calendar?.viewMode;

  useEffect(() => {
    if (!viewMode) return;
    const activeBtn =
      viewMode === "month"
        ? monthRef.current
        : viewMode === "week"
        ? weekRef.current
        : cardsRef.current;

    const measure = () => {
      if (!activeBtn) return;
      setPill({ left: activeBtn.offsetLeft, width: activeBtn.offsetWidth });
    };

    measure();

    if (typeof ResizeObserver === "undefined" || !groupRef.current) return;
    const observer = new ResizeObserver(measure);
    observer.observe(groupRef.current);
    return () => observer.disconnect();
  }, [viewMode]);

  if (!calendar) return null;

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const order: Array<"month" | "week" | "cards"> = ["month", "week", "cards"];
    const refs = [monthRef, weekRef, cardsRef];
    const currentIndex = order.indexOf(calendar.viewMode);
    const nextIndex =
      e.key === "ArrowRight"
        ? (currentIndex + 1) % order.length
        : (currentIndex - 1 + order.length) % order.length;
    calendar.setViewMode(order[nextIndex]);
    refs[nextIndex].current?.focus();
  };

  return (
    <div className="flex items-center p-1 rounded-xl bg-zinc-100/90 border border-zinc-200/80 gap-0.5 lg:gap-1 text-xs shadow-2xs">
      {/* Calendar View Switcher (Month | Week | Board) with sliding active pill */}
      <div
        ref={groupRef}
        role="tablist"
        aria-label="Calendar view"
        onKeyDown={handleTabKeyDown}
        className="relative flex items-center gap-0.5 lg:gap-1"
      >
        {pill && (
          <div
            aria-hidden="true"
            style={{
              width: `${pill.width}px`,
              transform: `translate3d(${pill.left}px, 0, 0)`,
            }}
            className="pointer-events-none absolute top-0 bottom-0 left-0 rounded-lg bg-white shadow-xs transition-[transform,width] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]"
          />
        )}
        <button
          ref={monthRef}
          type="button"
          role="tab"
          tabIndex={calendar.viewMode === "month" ? 0 : -1}
          aria-selected={calendar.viewMode === "month"}
          onClick={() => calendar.setViewMode("month")}
          title="Month View"
          className={`relative z-10 h-7 px-2.5 lg:px-3 rounded-lg font-medium transition-colors duration-150 cursor-pointer flex items-center gap-1 lg:gap-1.5 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/35 ${
            calendar.viewMode === "month"
              ? `text-zinc-900 font-semibold ${!pill ? "bg-white shadow-xs" : ""}`
              : "text-zinc-600 hover:text-zinc-900 hover:bg-white/50"
          }`}
        >
          <CalendarIcon className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Month</span>
        </button>
        <button
          ref={weekRef}
          type="button"
          role="tab"
          tabIndex={calendar.viewMode === "week" ? 0 : -1}
          aria-selected={calendar.viewMode === "week"}
          onClick={() => calendar.setViewMode("week")}
          title="Week View"
          className={`relative z-10 h-7 px-2.5 lg:px-3 rounded-lg font-medium transition-colors duration-150 cursor-pointer flex items-center gap-1 lg:gap-1.5 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/35 ${
            calendar.viewMode === "week"
              ? `text-zinc-900 font-semibold ${!pill ? "bg-white shadow-xs" : ""}`
              : "text-zinc-600 hover:text-zinc-900 hover:bg-white/50"
          }`}
        >
          <CalendarDays className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Week</span>
        </button>
        <button
          ref={cardsRef}
          type="button"
          role="tab"
          tabIndex={calendar.viewMode === "cards" ? 0 : -1}
          aria-selected={calendar.viewMode === "cards"}
          onClick={() => calendar.setViewMode("cards")}
          title="Board View"
          className={`relative z-10 h-7 px-2.5 lg:px-3 rounded-lg font-medium transition-colors duration-150 cursor-pointer flex items-center gap-1 lg:gap-1.5 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/35 ${
            calendar.viewMode === "cards"
              ? `text-zinc-900 font-semibold ${!pill ? "bg-white shadow-xs" : ""}`
              : "text-zinc-600 hover:text-zinc-900 hover:bg-white/50"
          }`}
        >
          <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Board</span>
        </button>
      </div>

      {/* Hairline Divider & Workspace Shortcuts */}
      {(user?.isPrincipal ||
        user?.isVicePrincipal ||
        user?.isHod ||
        user?.isActingHod ||
        user?.isFic ||
        user?.isLead ||
        user?.isStaff ||
        user?.isAdmin) && (
        <>
          <div className="w-px h-4 bg-zinc-300/80 mx-1 shrink-0" aria-hidden="true" />

          {(user?.isPrincipal || user?.isVicePrincipal) && (
            <Link
              href="/principal"
              className="px-2.5 lg:px-3 py-1.5 rounded-lg font-medium transition-all cursor-pointer flex items-center gap-1.5 text-purple-900 hover:bg-white/80 hover:text-purple-950 active:scale-[0.98]"
              title={user?.role === "vice_principal" ? "Vice Principal Desk" : "Principal Desk"}
            >
              <GraduationCap className="w-3.5 h-3.5 text-purple-600" />
              <span>{user?.role === "vice_principal" ? "Vice Principal Desk" : "Principal Desk"}</span>
            </Link>
          )}

          {(user?.isHod || user?.isActingHod) && (
            <Link
              href="/hod"
              className="px-2.5 lg:px-3 py-1.5 rounded-lg font-medium transition-all cursor-pointer flex items-center gap-1.5 text-teal-900 hover:bg-white/80 hover:text-teal-950 active:scale-[0.98]"
              title="HOD Approval Desk"
            >
              <Building2 className="w-3.5 h-3.5 text-teal-600" />
              <span>HOD Desk</span>
            </Link>
          )}

          {user?.isFic && (
            <Link
              href="/fic"
              className="px-2.5 lg:px-3 py-1.5 rounded-lg font-medium transition-all cursor-pointer flex items-center gap-1.5 text-cyan-900 hover:bg-white/80 hover:text-cyan-950 active:scale-[0.98]"
              title="FIC Approval Desk"
            >
              <UserCheck className="w-3.5 h-3.5 text-cyan-600" />
              <span>FIC Desk</span>
            </Link>
          )}

          {(user?.isLead || user?.isStaff) && (
            <Link
              href="/lead"
              className="px-2.5 lg:px-3 py-1.5 rounded-lg font-medium transition-all cursor-pointer flex items-center gap-1.5 text-indigo-900 hover:bg-white/80 hover:text-indigo-950 active:scale-[0.98]"
              title="Proposer Workspace"
            >
              <LayoutGrid className="w-3.5 h-3.5 text-indigo-600" />
              <span>{user?.isLead ? "Lead Workspace" : "Workspace"}</span>
            </Link>
          )}

          {user?.isAdmin && (
            <Link
              href="/admin"
              className="px-2.5 lg:px-3 py-1.5 rounded-lg font-medium transition-all cursor-pointer flex items-center gap-1.5 text-amber-900 hover:bg-white/80 hover:text-amber-950 active:scale-[0.98]"
              title="Admin Console"
            >
              <Shield className="w-3.5 h-3.5 text-amber-600" />
              <span>Admin Console</span>
            </Link>
          )}
        </>
      )}
    </div>
  );
}
