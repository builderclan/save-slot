"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import { Clock, ExternalLink, Eye, MapPin, Trash2 } from "lucide-react";
import type { CampusEvent } from "@/types/database";
import { CategoryBadge } from "@/features/events";

export type AdminEventSortField = "title" | "club" | "venue" | "time";

export interface AdminEventsListProps {
  events: CampusEvent[];
  onDeleteEvent: (eventId: string) => void;
  onPreviewEvent?: (event: CampusEvent) => void;
  actionInProgress?: string | null;
  sortField: AdminEventSortField;
  sortDirection: "asc" | "desc";
  onSort: (field: AdminEventSortField) => void;
  renderSortIndicator: (field: AdminEventSortField) => ReactNode;
}

const STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  pending_fic: "Pending FIC",
  pending_stage2: "Pending HOD",
  pending_executive: "Pending Executive",
  needs_reschedule: "Needs Reschedule",
  pending_report_verification: "Pending Report",
  published: "Published",
  completed: "Completed",
  rejected: "Declined",
  cancelled: "Cancelled",
};

function formatEventStatus(status: string): string {
  return STATUS_LABELS[status] ?? status.replace(/_/g, " ");
}

function getStatusBadgeClass(status: string): string {
  if (status === "published" || status === "completed") {
    return "bg-emerald-50 border-emerald-200/80 text-emerald-800";
  }
  if (
    status === "pending_stage2" ||
    status === "pending_executive" ||
    status === "needs_reschedule" ||
    status === "pending_report_verification"
  ) {
    return "bg-amber-50 border-amber-200/80 text-amber-800";
  }
  return "bg-rose-50 border-rose-200/80 text-rose-800";
}

export function AdminEventsList({
  events,
  onDeleteEvent,
  onPreviewEvent,
  actionInProgress,
  sortField,
  sortDirection,
  onSort,
  renderSortIndicator,
}: AdminEventsListProps) {
  return (
    <>
      {/* MOBILE FULL-SCREEN DATE-RAIL LIST (< md) */}
      <div className="md:hidden divide-y divide-zinc-100 bg-white">
        {events.map((ev) => {
          const eventDate = parseISO(ev.start_time);
          return (
            <div
              key={ev.id}
              className="w-full text-left px-4 py-3.5 active:bg-slate-100/70 transition-colors flex items-center gap-3.5 group"
            >
              {/* Left Date Block */}
              <div className="w-11 shrink-0 flex flex-col items-center justify-center rounded-xl bg-zinc-100/80 border border-zinc-200/70 py-1.5 group-hover:bg-indigo-50/70 group-hover:border-indigo-200/80 transition-colors">
                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 group-hover:text-indigo-600 transition-colors leading-none">
                  {format(eventDate, "MMM")}
                </span>
                <span className="text-base font-bold text-zinc-900 group-hover:text-indigo-700 transition-colors tabular-nums leading-tight my-0.5">
                  {format(eventDate, "d")}
                </span>
                <span className="text-[10px] font-medium text-zinc-400 leading-none">
                  {format(eventDate, "EEE")}
                </span>
              </div>

              {/* Center Event Details */}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
                  <span className="text-[11px] font-medium text-zinc-500 truncate max-w-[130px]">
                    {ev.community?.name || "Campus Community"}
                  </span>
                  <CategoryBadge category={ev.category} size="sm" showDot />
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${getStatusBadgeClass(ev.status)}`}
                  >
                    {formatEventStatus(ev.status)}
                  </span>
                </div>
                <h4 className="text-xs font-semibold text-zinc-900 leading-snug line-clamp-1">
                  {onPreviewEvent ? (
                    <button
                      type="button"
                      onClick={() => onPreviewEvent(ev)}
                      className="text-left hover:text-indigo-600 group-hover:text-indigo-600 transition-colors cursor-pointer focus-visible:outline-none focus-visible:underline"
                    >
                      {ev.title}
                    </button>
                  ) : (
                    ev.title
                  )}
                </h4>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-zinc-500">
                  <span className="inline-flex items-center gap-1 text-zinc-600 whitespace-nowrap tabular-nums">
                    <Clock className="w-3 h-3 text-zinc-400 shrink-0" aria-hidden="true" />
                    <span>{format(eventDate, "h:mm a")}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-zinc-500 truncate max-w-[140px]">
                    <MapPin className="w-3 h-3 text-zinc-400 shrink-0" aria-hidden="true" />
                    <span className="truncate">{ev.venue?.name || ev.location_name}</span>
                  </span>
                </div>
              </div>

              {/* Actions */}
              <div className="shrink-0 flex items-center gap-1.5">
                {onPreviewEvent && (
                  <button
                    type="button"
                    onClick={() => onPreviewEvent(ev)}
                    aria-label={`Preview ${ev.title}`}
                    className="w-11 h-11 flex items-center justify-center rounded-lg border border-zinc-200/90 bg-white text-zinc-500 hover:text-indigo-600 hover:bg-zinc-50 active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                  >
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
                {(ev.status === "draft" || ev.status === "rejected") && (
                  <button
                    type="button"
                    disabled={actionInProgress === ev.id}
                    onClick={() => onDeleteEvent(ev.id)}
                    aria-label={`Delete ${ev.title}`}
                    className="w-11 h-11 flex items-center justify-center rounded-lg border border-zinc-200/90 bg-white text-zinc-400 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200 active:scale-[0.98] cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* DESKTOP TABLE VIEW (md+) */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full table-fixed text-left text-xs text-zinc-700">
          <thead className="text-zinc-500 text-[11px] font-semibold tracking-wide border-b border-zinc-200/80 select-none">
            <tr>
              <th
                scope="col"
                aria-sort={sortField === "title" ? (sortDirection === "asc" ? "ascending" : "descending") : "none"}
                className="w-[24%] lg:w-[26%] py-3.5 px-4 first:pl-6 md:first:pl-10 lg:first:pl-12 transition-colors group/th"
              >
                <button
                  type="button"
                  onClick={() => onSort("title")}
                  className="w-full flex items-center gap-1.5 text-left cursor-pointer hover:text-zinc-900 focus-visible:outline-none focus-visible:text-indigo-600"
                >
                  <span>Event</span>
                  {renderSortIndicator("title")}
                </button>
              </th>
              <th scope="col" className="w-24 lg:w-28 py-3.5 px-4 whitespace-nowrap">
                Type
              </th>
              <th
                scope="col"
                aria-sort={sortField === "club" ? (sortDirection === "asc" ? "ascending" : "descending") : "none"}
                className="w-[16%] py-3.5 px-4 transition-colors group/th whitespace-nowrap"
              >
                <button
                  type="button"
                  onClick={() => onSort("club")}
                  className="w-full flex items-center gap-1.5 text-left cursor-pointer hover:text-zinc-900 focus-visible:outline-none focus-visible:text-indigo-600"
                >
                  <span>Host Club</span>
                  {renderSortIndicator("club")}
                </button>
              </th>
              <th
                scope="col"
                aria-sort={sortField === "venue" ? (sortDirection === "asc" ? "ascending" : "descending") : "none"}
                className="w-[15%] py-3.5 px-4 transition-colors group/th whitespace-nowrap"
              >
                <button
                  type="button"
                  onClick={() => onSort("venue")}
                  className="w-full flex items-center gap-1.5 text-left cursor-pointer hover:text-zinc-900 focus-visible:outline-none focus-visible:text-indigo-600"
                >
                  <span>Venue</span>
                  {renderSortIndicator("venue")}
                </button>
              </th>
              <th
                scope="col"
                aria-sort={sortField === "time" ? (sortDirection === "asc" ? "ascending" : "descending") : "none"}
                className="w-32 lg:w-36 py-3.5 px-4 transition-colors group/th whitespace-nowrap"
              >
                <button
                  type="button"
                  onClick={() => onSort("time")}
                  className="w-full flex items-center gap-1.5 text-left cursor-pointer hover:text-zinc-900 focus-visible:outline-none focus-visible:text-indigo-600"
                >
                  <span>Date &amp; Time</span>
                  {renderSortIndicator("time")}
                </button>
              </th>
              <th scope="col" className="w-32 lg:w-36 py-3.5 px-4 whitespace-nowrap">
                Status
              </th>
              <th
                scope="col"
                className="w-40 py-3.5 px-4 last:pr-6 md:last:pr-10 lg:last:pr-12 text-right whitespace-nowrap"
              >
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {events.map((ev) => {
              const eventDate = parseISO(ev.start_time);
              return (
                <tr key={ev.id} className="hover:bg-zinc-50/70 transition-colors group">
                  <td className="py-4.5 px-4 first:pl-6 md:first:pl-10 lg:first:pl-12 min-w-0">
                    {onPreviewEvent ? (
                      <button
                        type="button"
                        onClick={() => onPreviewEvent(ev)}
                        className="block w-full text-left font-semibold text-zinc-900 truncate group-hover:text-indigo-600 transition-colors cursor-pointer focus-visible:outline-none focus-visible:underline"
                      >
                        {ev.title}
                      </button>
                    ) : (
                      <span className="block font-semibold text-zinc-900 truncate">
                        {ev.title}
                      </span>
                    )}
                  </td>
                  <td className="py-4.5 px-4 whitespace-nowrap">
                    <CategoryBadge category={ev.category} size="sm" showDot />
                  </td>
                  <td className="py-4.5 px-4 text-zinc-600 font-medium min-w-0">
                    <span className="block truncate">
                      {ev.community?.name || "Campus Community"}
                    </span>
                  </td>
                  <td className="py-4.5 px-4 text-zinc-600 min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <MapPin className="w-3.5 h-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
                      <span className="truncate">{ev.venue?.name || ev.location_name}</span>
                    </div>
                  </td>
                  <td className="py-4.5 px-4 text-zinc-600 whitespace-nowrap tabular-nums">
                    <div className="flex flex-col">
                      <span className="font-medium text-zinc-900">
                        {format(eventDate, "MMM d, yyyy")}
                      </span>
                      <span className="text-[11px] text-zinc-400 mt-0.5">
                        {format(eventDate, "h:mm a")}
                      </span>
                    </div>
                  </td>
                  <td className="py-4.5 px-4 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${getStatusBadgeClass(ev.status)}`}
                    >
                      {formatEventStatus(ev.status)}
                    </span>
                  </td>
                  <td className="py-4.5 px-4 last:pr-6 md:last:pr-10 lg:last:pr-12 text-right whitespace-nowrap">
                    <div className="flex items-center justify-end gap-1.5">
                      {onPreviewEvent && (
                        <button
                          type="button"
                          onClick={() => onPreviewEvent(ev)}
                          className="p-1.5 rounded-lg border border-zinc-200/90 bg-white hover:bg-zinc-50 text-zinc-500 hover:text-indigo-600 transition-colors cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                          title="Preview Event"
                          aria-label={`Preview ${ev.title}`}
                        >
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                      {ev.status === "published" && (
                        <Link
                          href="/"
                          className="p-1.5 rounded-lg border border-zinc-200/90 bg-white hover:bg-zinc-50 text-zinc-500 hover:text-zinc-900 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                          title="View on Notice Board"
                          aria-label={`View ${ev.title} on Notice Board`}
                        >
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </Link>
                      )}
                      {(ev.status === "draft" || ev.status === "rejected") && (
                        <button
                          type="button"
                          disabled={actionInProgress === ev.id}
                          onClick={() => onDeleteEvent(ev.id)}
                          className="p-1.5 rounded-lg border border-zinc-200/90 bg-white hover:bg-rose-50 hover:border-rose-200 text-zinc-400 hover:text-rose-600 transition-colors cursor-pointer disabled:opacity-50 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
                          title="Delete Event"
                          aria-label={`Delete ${ev.title}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
