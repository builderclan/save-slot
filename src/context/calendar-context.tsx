"use client";

import React, { createContext, useContext, useState, useCallback, useMemo } from "react";
import { addMonths, subMonths, addWeeks, subWeeks } from "date-fns";
import type { Department } from "@/types/database";
import type { NoticeBoardOriginFilter } from "@/features/events/components/sidebar-origin-filter";

export type ViewMode = "month" | "week" | "cards";

export interface CalendarFeedContext {
  selectedOrigin: NoticeBoardOriginFilter;
  selectedDepartmentId: string;
  departments: Department[];
}

interface CalendarContextType {
  activeDate: Date;
  setActiveDate: (date: Date) => void;
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
  search: string;
  setSearch: (query: string) => void;
  feedContext: CalendarFeedContext;
  setFeedContext: (ctx: CalendarFeedContext) => void;
  handlePrev: () => void;
  handleNext: () => void;
  handleToday: () => void;
}

const DEFAULT_FEED_CONTEXT: CalendarFeedContext = {
  selectedOrigin: "all",
  selectedDepartmentId: "all",
  departments: [],
};

const CalendarContext = createContext<CalendarContextType | undefined>(undefined);

export function CalendarProvider({ children }: { children: React.ReactNode }) {
  const [activeDate, setActiveDate] = useState<Date>(new Date());
  const [viewMode, setViewMode] = useState<ViewMode>("month");
  const [search, setSearch] = useState("");
  const [feedContext, setFeedContext] = useState<CalendarFeedContext>(DEFAULT_FEED_CONTEXT);

  const handlePrev = useCallback(() => {
    setActiveDate((prev) => (viewMode === "week" ? subWeeks(prev, 1) : subMonths(prev, 1)));
  }, [viewMode]);

  const handleNext = useCallback(() => {
    setActiveDate((prev) => (viewMode === "week" ? addWeeks(prev, 1) : addMonths(prev, 1)));
  }, [viewMode]);

  const handleToday = useCallback(() => {
    setActiveDate(new Date());
  }, []);

  const value = useMemo(
    () => ({
      activeDate,
      setActiveDate,
      viewMode,
      setViewMode,
      search,
      setSearch,
      feedContext,
      setFeedContext,
      handlePrev,
      handleNext,
      handleToday,
    }),
    [activeDate, viewMode, search, feedContext, handlePrev, handleNext, handleToday]
  );

  return <CalendarContext.Provider value={value}>{children}</CalendarContext.Provider>;
}

export function useCalendar() {
  const context = useContext(CalendarContext);
  return context;
}
