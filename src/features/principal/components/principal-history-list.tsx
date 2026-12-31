"use client";

import type { ReactNode } from "react";
import { format, parseISO } from "date-fns";
import {
  Calendar,
  CheckCircle2,
  ChevronRight,
  MapPin,
  XCircle,
} from "lucide-react";
import { CampusEvent } from "@/types/database";
import { CategoryBadge } from "@/features/events/components/category-badge";
import { formatDisplayName } from "@/lib/utils";

export type HistorySortField =
  | "title"
  | "club"
  | "scheduled"
  | "verdict"
  | "reviewer"
  | "decision_date";

export function getInitials(name?: string | null): string {
  const formatted = formatDisplayName(name);
  if (!formatted) return "CE";
  const parts = formatted.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getHostLabel(ev: CampusEvent): string {
  if (ev.community?.name) return ev.community.name;
  if (ev.department?.name) return ev.department.name;
  if (ev.origin_type === "college") return "College Event";
  return "Campus Community";
}

export function getRoleLabel(role?: string | null): string {
  if (role === "principal") return "Principal";
  if (role === "vice_principal") return "Vice Principal";
  if (role === "admin") return "Administrator";
  return "Executive";
}

export interface PrincipalHistoryListProps {
  events: CampusEvent[];
  onSelectEvent: (ev: CampusEvent) => void;
  onSort: (field: HistorySortField) => void;
  renderSortIndicator: (field: HistorySortField) => ReactNode;
}

export function PrincipalHistoryList({
  events,
  onSelectEvent,
  onSort,
  renderSortIndicator,
}: PrincipalHistoryListProps) {
  return (
    <>
      {/* MOBILE AUDIT LIST (< md) */}
      <div className="md:hidden divide-y divide-zinc-100 bg-white">
        {events.map((ev) => {
          const isApproved = ev.status === "published" || ev.status === "completed";
          const decisionDate = ev.updated_at || ev.created_at || ev.start_time;
          return (
            <button
              key={ev.id}
              type="button"
              onClick={() => onSelectEvent(ev)}
              className="w-full text-left px-4 py-3 hover:bg-zinc-50 active:bg-zinc-100/80 transition-colors flex items-start gap-3 group cursor-pointer"
            >
              {/* Left Verdict Pill */}
              <div
                className={`w-10 shrink-0 flex flex-col items-center justify-center rounded-lg py-1.5 border mt-0.5 ${
                  isApproved
                    ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                    : "bg-rose-50 border-rose-200 text-rose-800"
                }`}
              >
                {isApproved ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mb-0.5" aria-hidden="true" />
                ) : (
                  <XCircle className="w-3.5 h-3.5 text-rose-600 mb-0.5" aria-hidden="true" />
                )}
                <span className="text-xs font-medium leading-none">
                  {isApproved ? "OK" : "No"}
                </span>
              </div>

              {/* Center Event Details */}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
                  <span className="text-xs font-medium text-zinc-500 truncate max-w-[160px]">
                    {getHostLabel(ev)}
                  </span>
                  <CategoryBadge category={ev.category} size="sm" showDot />
                </div>
                <h4 className="text-sm font-semibold text-zinc-900 group-hover:text-indigo-600 transition-colors leading-snug">
                  {ev.title}
                </h4>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-zinc-500">
                  <span className="inline-flex items-center gap-1 whitespace-nowrap">
                    <Calendar className="w-3.5 h-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
                    <span>{format(parseISO(ev.start_time), "MMM d, h:mm a")}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 truncate max-w-[140px]">
                    <MapPin className="w-3.5 h-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
                    <span className="truncate">{ev.venue?.name || "Venue"}</span>
                  </span>
                </div>

                {/* Reviewer line */}
                <div className="mt-1.5 flex items-center gap-1.5 text-xs text-zinc-600">
                  <span className="text-zinc-400">By</span>
                  <span className="font-medium text-zinc-800 truncate">
                    {formatDisplayName(ev.reviewer?.full_name) || "Campus Executive"}
                  </span>
                  <span className="text-zinc-300">•</span>
                  <span className="text-zinc-400 shrink-0">
                    {format(parseISO(decisionDate), "MMM d")}
                  </span>
                </div>

                {/* Rejection Remarks */}
                {ev.status === "rejected" && ev.rejection_reason && (
                  <div className="mt-2 p-2 rounded-xl bg-rose-50/80 border border-rose-200/60 text-xs text-rose-800 leading-relaxed italic break-words w-full">
                    &ldquo;{ev.rejection_reason}&rdquo;
                  </div>
                )}
              </div>

              {/* Right Chevron */}
              <div className="shrink-0 flex items-center self-center pl-1 text-zinc-300 group-hover:text-zinc-500 group-hover:translate-x-0.5 transition-all">
                <ChevronRight className="w-4 h-4" />
              </div>
            </button>
          );
        })}
      </div>

      {/* DESKTOP CARDLESS DATA TABLE (md+) */}
      <div className="hidden md:block bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] table-fixed text-left text-sm text-zinc-700 border-collapse">
            <thead className="text-zinc-500 text-xs font-medium border-b border-zinc-200/80 select-none">
              <tr>
                <th
                  scope="col"
                  onClick={() => onSort("title")}
                  className="w-[24%] py-3 px-4 first:pl-6 lg:first:pl-10 cursor-pointer hover:text-zinc-900 transition-colors group/th"
                >
                  <div className="flex items-center gap-1.5">
                    <span>Event</span>
                    {renderSortIndicator("title")}
                  </div>
                </th>
                <th
                  scope="col"
                  onClick={() => onSort("club")}
                  className="w-[16%] py-3 px-4 cursor-pointer hover:text-zinc-900 transition-colors group/th whitespace-nowrap"
                >
                  <div className="flex items-center gap-1.5">
                    <span>Host</span>
                    {renderSortIndicator("club")}
                  </div>
                </th>
                <th
                  scope="col"
                  onClick={() => onSort("scheduled")}
                  className="w-[18%] py-3 px-4 cursor-pointer hover:text-zinc-900 transition-colors group/th whitespace-nowrap"
                >
                  <div className="flex items-center gap-1.5">
                    <span>Date</span>
                    {renderSortIndicator("scheduled")}
                  </div>
                </th>
                <th
                  scope="col"
                  onClick={() => onSort("verdict")}
                  className="w-[11%] py-3 px-4 cursor-pointer hover:text-zinc-900 transition-colors group/th whitespace-nowrap"
                >
                  <div className="flex items-center gap-1.5">
                    <span>Verdict</span>
                    {renderSortIndicator("verdict")}
                  </div>
                </th>
                <th
                  scope="col"
                  onClick={() => onSort("reviewer")}
                  className="w-[14%] py-3 px-4 cursor-pointer hover:text-zinc-900 transition-colors group/th whitespace-nowrap"
                >
                  <div className="flex items-center gap-1.5">
                    <span>Reviewed By</span>
                    {renderSortIndicator("reviewer")}
                  </div>
                </th>
                <th
                  scope="col"
                  onClick={() => onSort("decision_date")}
                  className="w-[17%] py-3 px-4 cursor-pointer hover:text-zinc-900 transition-colors group/th"
                >
                  <div className="flex items-center gap-1.5">
                    <span>Remarks</span>
                    {renderSortIndicator("decision_date")}
                  </div>
                </th>
                <th scope="col" className="w-10 py-3 px-4 last:pr-6 lg:last:pr-10 text-right">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {events.map((ev) => {
                const isApproved = ev.status === "published" || ev.status === "completed";
                const decisionTimestamp = ev.updated_at || ev.created_at || ev.start_time;
                const hostLabel = getHostLabel(ev);

                return (
                  <tr
                    key={ev.id}
                    onClick={() => onSelectEvent(ev)}
                    className="hover:bg-zinc-50/80 transition-colors cursor-pointer group"
                  >
                    <td className="py-4 px-4 first:pl-6 lg:first:pl-10 min-w-0">
                      <div
                        className="font-semibold text-zinc-900 group-hover:text-indigo-600 transition-colors truncate text-sm"
                        title={ev.title}
                      >
                        {ev.title}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5">
                        <CategoryBadge category={ev.category} size="sm" showDot />
                      </div>
                    </td>

                    <td className="py-4 px-4 min-w-0">
                      <span
                        className="text-sm text-zinc-700 truncate block"
                        title={hostLabel}
                      >
                        {hostLabel}
                      </span>
                    </td>

                    <td className="py-4 px-4 min-w-0">
                      <div className="flex items-center gap-1.5 text-zinc-800 font-medium text-sm whitespace-nowrap tabular-nums">
                        <span>{format(parseISO(ev.start_time), "MMM d, yyyy")}</span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-1 text-xs text-zinc-500 min-w-0">
                        <span className="truncate" title={ev.venue?.name || "Venue"}>
                          {ev.venue?.name || "Campus Venue"}
                        </span>
                        <span className="text-zinc-300 shrink-0">•</span>
                        <span className="shrink-0 tabular-nums">{format(parseISO(ev.start_time), "h:mm a")}</span>
                      </div>
                    </td>

                    <td className="py-4 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border ${
                          isApproved
                            ? "bg-emerald-50 border-emerald-200/80 text-emerald-800"
                            : "bg-rose-50 border-rose-200/80 text-rose-800"
                        }`}
                      >
                        {isApproved ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                            Approved
                          </>
                        ) : (
                          <>
                            <XCircle className="w-3.5 h-3.5 text-rose-600" aria-hidden="true" />
                            Declined
                          </>
                        )}
                      </span>
                    </td>

                    <td className="py-4 px-4 min-w-0">
                      <div
                        className="font-medium text-zinc-900 text-sm truncate"
                        title={formatDisplayName(ev.reviewer?.full_name) || "Campus Executive"}
                      >
                        {formatDisplayName(ev.reviewer?.full_name) || "Campus Executive"}
                      </div>
                      <div className="text-xs text-zinc-400 leading-tight truncate mt-0.5">
                        {getRoleLabel(ev.reviewer?.role)}
                      </div>
                    </td>

                    <td className="py-4 px-4 min-w-0">
                      <div className="text-xs font-medium text-zinc-500 tabular-nums">
                        {format(parseISO(decisionTimestamp), "MMM d, yyyy")}
                      </div>
                      <div className="mt-0.5 text-xs leading-relaxed">
                        {ev.status === "rejected" ? (
                          <p
                            className="text-rose-700 font-medium italic line-clamp-2 break-words"
                            title={ev.rejection_reason || "Declined without remarks"}
                          >
                            &ldquo;{ev.rejection_reason || "Declined without remarks"}&rdquo;
                          </p>
                        ) : (
                          <span className="text-zinc-400">
                            {ev.status === "completed" ? "Completed" : "Published"}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-4 px-4 last:pr-6 lg:last:pr-10 text-right">
                      <ChevronRight className="w-4 h-4 text-zinc-300 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition-all inline-block" aria-hidden="true" />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
