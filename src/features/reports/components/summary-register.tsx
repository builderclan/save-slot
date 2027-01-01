"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format, parseISO } from "date-fns";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Calendar,
  ChevronRight,
  Download,
  Files,
  Printer,
  Search,
  X,
} from "lucide-react";
import { useSummaryRegister } from "../hooks/use-summary-register";
import type { SummaryRegisterRow } from "@/server/reports";

const STATUS_OPTIONS = [
  { value: "", label: "All Statuses" },
  { value: "completed", label: "Completed" },
  { value: "published", label: "Published (Live)" },
  { value: "pending_report_verification", label: "Pending Verification" },
  { value: "pending_stage2", label: "Pending Stage 2" },
  { value: "pending_executive", label: "Pending Executive" },
  { value: "needs_reschedule", label: "Needs Reschedule" },
  { value: "rejected", label: "Rejected" },
  { value: "cancelled", label: "Cancelled" },
];

const ORIGIN_OPTIONS = [
  { value: "", label: "All Origins" },
  { value: "community", label: "Community / Club" },
  { value: "department", label: "Department" },
  { value: "college", label: "College" },
];

const STATUS_STYLES: Record<string, { label: string; dot: string; text: string }> = {
  completed: { label: "Completed", dot: "bg-teal-600", text: "text-zinc-700" },
  published: { label: "Published", dot: "bg-emerald-600", text: "text-zinc-700" },
  pending_report_verification: { label: "Pending Verification", dot: "bg-indigo-600", text: "text-indigo-700" },
  pending_stage2: { label: "Pending Stage 2", dot: "bg-amber-500", text: "text-amber-700" },
  pending_executive: { label: "Pending Executive", dot: "bg-amber-500", text: "text-amber-700" },
  needs_reschedule: { label: "Needs Reschedule", dot: "bg-orange-500", text: "text-orange-700" },
  rejected: { label: "Rejected", dot: "bg-rose-600", text: "text-rose-700" },
  cancelled: { label: "Cancelled", dot: "bg-zinc-400", text: "text-zinc-500" },
  draft: { label: "Draft", dot: "bg-zinc-400", text: "text-zinc-600" },
};

function formatStatusLabel(status: string): string {
  return STATUS_STYLES[status]?.label ?? status.replace(/_/g, " ");
}

function StatusBadge({ status }: { status: string }) {
  const style = STATUS_STYLES[status];
  const dot = style?.dot ?? "bg-zinc-400";
  const text = style?.text ?? "text-zinc-700";
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs whitespace-nowrap print:text-[9px] print:text-zinc-900 ${text}`}>
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 print:hidden ${dot}`} aria-hidden="true" />
      <span>{formatStatusLabel(status)}</span>
    </span>
  );
}

type SortKey = "title" | "date" | "participants" | "fund";
type SortState = { key: SortKey; dir: "asc" | "desc" } | null;

function SortIndicator({
  column,
  sort,
}: {
  column: SortKey;
  sort: SortState;
}) {
  if (sort?.key === column) {
    return sort.dir === "asc" ? (
      <ArrowUp className="w-3 h-3 text-zinc-800 shrink-0" />
    ) : (
      <ArrowDown className="w-3 h-3 text-zinc-800 shrink-0" />
    );
  }
  return (
    <ArrowUpDown className="w-3 h-3 text-zinc-400 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
  );
}

function TotalsRow({
  rows,
  showAy,
}: {
  rows: SummaryRegisterRow[];
  showAy: boolean;
}) {
  const totalParticipants = rows.reduce((s, r) => s + r.total_participants, 0);
  const totalBudget = rows.reduce((s, r) => s + r.estimated_budget, 0);
  const totalFund = rows.reduce((s, r) => s + r.actual_fund_used, 0);
  return (
    <tr className="bg-zinc-50 border-t-2 border-zinc-300 font-semibold text-xs text-zinc-900 print:bg-zinc-100 print:text-[9.5px] print:border-t-2 print:border-zinc-500">
      <td
        className="px-3 py-2.5 print:px-2 print:py-1.5 print:border print:border-zinc-400"
        colSpan={showAy ? 5 : 4}
      >
        Totals — {rows.length} event{rows.length !== 1 ? "s" : ""}
      </td>
      <td className="px-3 py-2.5 text-right tabular-nums print:px-2 print:py-1.5 print:border print:border-zinc-400">
        {totalParticipants.toLocaleString("en-IN")}
      </td>
      <td className="px-3 py-2.5 text-right tabular-nums print:px-2 print:py-1.5 print:border print:border-zinc-400">
        <div>₹{totalFund.toLocaleString("en-IN")}</div>
        {totalBudget > 0 && (
          <div className="text-[10px] font-normal text-zinc-500 print:text-zinc-600">
            Est. ₹{totalBudget.toLocaleString("en-IN")}
          </div>
        )}
      </td>
      <td className="print:border print:border-zinc-400" />
    </tr>
  );
}

export function SummaryRegister() {
  const router = useRouter();
  const {
    filters,
    updateFilter,
    resetFilters,
    data,
    loading,
    error,
    initialized,
    loadRegister,
    downloadCsv,
  } = useSummaryRegister();

  const [searchInput, setSearchInput] = useState("");
  const [showDates, setShowDates] = useState(false);
  const [sort, setSort] = useState<SortState>(null);
  const [printedAt, setPrintedAt] = useState("");
  const isFirstLoad = useRef(true);

  useEffect(() => {
    const updateTimestamp = () => {
      setPrintedAt(format(new Date(), "dd MMM yyyy, HH:mm"));
    };
    updateTimestamp();
    window.addEventListener("beforeprint", updateTimestamp);
    return () => window.removeEventListener("beforeprint", updateTimestamp);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      const normalized = searchInput.trim() || undefined;
      if (normalized !== filters.search) {
        updateFilter("search", normalized);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, filters.search, updateFilter]);

  useEffect(() => {
    if (isFirstLoad.current) {
      isFirstLoad.current = false;
      loadRegister(filters);
      return;
    }
    loadRegister(filters);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);

  const rows = useMemo(() => data?.rows ?? [], [data?.rows]);
  const hasFilters = Boolean(
    filters.academicYear ||
      filters.originType ||
      filters.status ||
      filters.startDate ||
      filters.endDate ||
      filters.search ||
      searchInput.trim()
  );
  const hasDateFilters = Boolean(filters.startDate || filters.endDate);

  const metrics = useMemo(() => {
    let completed = 0;
    let published = 0;
    let inReview = 0;
    let rejected = 0;
    let cancelled = 0;
    let students = 0;
    let faculty = 0;
    let external = 0;
    let participants = 0;
    let estBudget = 0;
    let budgetedEvents = 0;
    let actualFund = 0;
    let fundedEvents = 0;

    for (const r of rows) {
      if (r.status === "completed") completed += 1;
      else if (r.status === "published") published += 1;
      else if (r.status === "rejected") rejected += 1;
      else if (r.status === "cancelled") cancelled += 1;
      else if (
        r.status === "pending_stage2" ||
        r.status === "pending_executive" ||
        r.status === "pending_report_verification" ||
        r.status === "needs_reschedule"
      ) {
        inReview += 1;
      }

      students += r.student_count;
      faculty += r.faculty_count;
      external += r.external_count;
      participants += r.total_participants;

      if (r.estimated_budget > 0) {
        estBudget += r.estimated_budget;
        budgetedEvents += 1;
      }
      if (r.actual_fund_used > 0) {
        actualFund += r.actual_fund_used;
        fundedEvents += 1;
      }
    }

    const utilizationPct =
      estBudget > 0 ? Math.round((actualFund / estBudget) * 100) : null;

    const statusParts: string[] = [];
    if (completed > 0) statusParts.push(`${completed} completed`);
    if (published > 0) statusParts.push(`${published} published`);
    if (inReview > 0) statusParts.push(`${inReview} in review`);
    if (rejected > 0) statusParts.push(`${rejected} rejected`);
    if (cancelled > 0) statusParts.push(`${cancelled} cancelled`);

    return {
      totalEvents: rows.length,
      completed,
      published,
      inReview,
      rejected,
      cancelled,
      statusSummary: statusParts.length > 0 ? statusParts.join(", ") : "No events",
      students,
      faculty,
      external,
      participants,
      estBudget,
      budgetedEvents,
      actualFund,
      fundedEvents,
      utilizationPct,
    };
  }, [rows]);

  const showAyColumn = useMemo(
    () => new Set(rows.map((r) => r.academic_year).filter(Boolean)).size > 1,
    [rows]
  );

  const toggleSort = (key: SortKey) => {
    setSort((prev) => {
      if (prev?.key === key) {
        return prev.dir === "desc" ? { key, dir: "asc" } : null;
      }
      return { key, dir: key === "title" ? "asc" : "desc" };
    });
  };

  const sortedRows = useMemo(() => {
    if (!sort) return rows;
    const copy = [...rows];
    const dir = sort.dir === "asc" ? 1 : -1;
    copy.sort((a, b) => {
      switch (sort.key) {
        case "title":
          return a.title.localeCompare(b.title) * dir;
        case "date":
          return a.start_time.localeCompare(b.start_time) * dir;
        case "participants":
          return (a.total_participants - b.total_participants) * dir;
        case "fund":
          return (a.actual_fund_used - b.actual_fund_used) * dir;
      }
    });
    return copy;
  }, [rows, sort]);

  const printScopeLabel = useMemo(() => {
    const parts: string[] = [];
    parts.push(`AY: ${filters.academicYear || "All"}`);
    if (filters.originType) {
      const originLabel =
        ORIGIN_OPTIONS.find((o) => o.value === filters.originType)?.label ??
        filters.originType;
      parts.push(`Origin: ${originLabel}`);
    } else {
      parts.push("Origin: All");
    }
    if (filters.status) {
      parts.push(`Status: ${formatStatusLabel(filters.status)}`);
    } else {
      parts.push("Status: All");
    }
    if (filters.startDate || filters.endDate) {
      parts.push(`Period: ${filters.startDate || "Start"} to ${filters.endDate || "Present"}`);
    }
    if (filters.search) {
      parts.push(`Query: "${filters.search}"`);
    }
    return parts.join(" · ");
  }, [filters]);

  const handleClearAll = () => {
    setSearchInput("");
    resetFilters();
  };

  const packetHref = useMemo(() => {
    const params = new URLSearchParams();
    if (filters.academicYear) params.set("academicYear", filters.academicYear);
    if (filters.originType) params.set("originType", filters.originType);
    if (filters.communityScope) params.set("communityScope", filters.communityScope);
    if (filters.departmentId) params.set("departmentId", filters.departmentId);
    if (filters.status) params.set("status", filters.status);
    if (filters.startDate) params.set("startDate", filters.startDate);
    if (filters.endDate) params.set("endDate", filters.endDate);
    if (filters.search) params.set("search", filters.search);
    const qs = params.toString();
    return qs ? `/reports/summary/print?${qs}` : "/reports/summary/print";
  }, [filters]);

  return (
    <div className="space-y-5 print:space-y-3">
      {/* A4 Landscape Print Stylesheet */}
      <style>{`
        @media print {
          @page { size: A4 landscape; margin: 12mm 14mm; }
          body {
            background: #ffffff !important;
            color: #09090b !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          thead { display: table-header-group; }
          tfoot { display: table-row-group; }
          tr { break-inside: avoid; page-break-inside: avoid; }
        }
      `}</style>

      {/* Web Page Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-xl font-semibold text-zinc-950 tracking-tight">
            Event Summary Register
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Institutional record for NAAC &amp; NBA reporting
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => downloadCsv(filters)}
            disabled={loading || rows.length === 0}
            className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 active:scale-[0.98] text-xs font-medium text-zinc-700 transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Download className="w-3.5 h-3.5 text-zinc-500" />
            Export CSV
          </button>
          <Link
            href={packetHref}
            aria-disabled={loading || rows.length === 0}
            tabIndex={loading || rows.length === 0 ? -1 : undefined}
            onClick={(e) => {
              if (loading || rows.length === 0) e.preventDefault();
            }}
            className={`px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 active:scale-[0.98] text-xs font-medium text-zinc-700 transition-all flex items-center gap-1.5 whitespace-nowrap ${
              loading || rows.length === 0 ? "pointer-events-none opacity-50" : ""
            }`}
          >
            <Files className="w-3.5 h-3.5 text-zinc-500" aria-hidden="true" />
            Dossier Packet
          </Link>
          <button
            type="button"
            onClick={() => window.print()}
            disabled={loading || !initialized || Boolean(error)}
            className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 active:scale-[0.98] text-white text-xs font-medium transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Printer className="w-3.5 h-3.5" />
            Print A4
          </button>
        </div>
      </div>

      {/* Print-Only Institutional Masthead */}
      <div className="hidden print:block border-b-2 border-zinc-900 pb-2.5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-base font-bold text-zinc-950 tracking-tight leading-tight">
              {data?.collegeSettings.college_name || "Institutional Event Register"}
            </h1>
            {data?.collegeSettings.letterhead_subtitle && (
              <p className="text-[10px] text-zinc-600 mt-0.5">
                {data.collegeSettings.letterhead_subtitle}
              </p>
            )}
            <p className="text-xs font-semibold text-zinc-900 mt-1.5 uppercase tracking-wide">
              Consolidated Event Summary Register (NAAC / NBA)
            </p>
          </div>
          <div className="text-right text-[10px] text-zinc-700 space-y-0.5 shrink-0 tabular-nums">
            <p>
              <span className="font-semibold text-zinc-900">Generated:</span>{" "}
              {printedAt || "—"}
            </p>
            <p>
              <span className="font-semibold text-zinc-900">Records:</span>{" "}
              {rows.length} event{rows.length !== 1 ? "s" : ""}
            </p>
            <p className="text-zinc-600">{printScopeLabel}</p>
          </div>
        </div>
      </div>

      {/* Print-Only Summary Strip */}
      {initialized && (
        <div className="hidden print:grid grid-cols-4 border border-zinc-400 divide-x divide-zinc-400 text-[10px] tabular-nums">
          <div className="px-2.5 py-1.5">
            <div className="text-zinc-600 font-medium">Total Events</div>
            <div className="text-xs font-bold text-zinc-950 mt-0.5">{metrics.totalEvents}</div>
            <div className="text-[9px] text-zinc-600">
              {metrics.completed} completed · {metrics.published} published · {metrics.inReview} in review
            </div>
          </div>
          <div className="px-2.5 py-1.5">
            <div className="text-zinc-600 font-medium">Total Participants</div>
            <div className="text-xs font-bold text-zinc-950 mt-0.5">
              {metrics.participants.toLocaleString("en-IN")}
            </div>
            <div className="text-[9px] text-zinc-600">
              {metrics.students} stu · {metrics.faculty} fac · {metrics.external} ext
            </div>
          </div>
          <div className="px-2.5 py-1.5">
            <div className="text-zinc-600 font-medium">Estimated Budget</div>
            <div className="text-xs font-bold text-zinc-950 mt-0.5">
              ₹{metrics.estBudget.toLocaleString("en-IN")}
            </div>
            <div className="text-[9px] text-zinc-600">
              Across {metrics.budgetedEvents} budgeted event{metrics.budgetedEvents !== 1 ? "s" : ""}
            </div>
          </div>
          <div className="px-2.5 py-1.5">
            <div className="text-zinc-600 font-medium">Actual Fund Used</div>
            <div className="text-xs font-bold text-zinc-950 mt-0.5">
              ₹{metrics.actualFund.toLocaleString("en-IN")}
            </div>
            <div className="text-[9px] text-zinc-600">
              {metrics.utilizationPct !== null
                ? `${metrics.utilizationPct}% of est. budget`
                : `Across ${metrics.fundedEvents} funded event${metrics.fundedEvents !== 1 ? "s" : ""}`}
            </div>
          </div>
        </div>
      )}

      {/* Flat Ledger Summary Strip (Web) */}
      <div
        className={`grid grid-cols-1 sm:grid-cols-2 ${
          metrics.budgetedEvents > 0 ? "lg:grid-cols-4" : "lg:grid-cols-3"
        } rounded-lg border border-zinc-200 bg-white divide-y sm:divide-y-0 sm:divide-x divide-zinc-200 print:hidden`}
      >
        <div className="px-4 py-3.5">
          <div className="text-xs font-medium text-zinc-500">Events</div>
          <div className="text-xl font-semibold text-zinc-950 tabular-nums mt-0.5">
            {initialized ? metrics.totalEvents.toLocaleString("en-IN") : "—"}
          </div>
          <p className="text-[11px] text-zinc-500 mt-1 tabular-nums">
            {initialized ? metrics.statusSummary : "Loading…"}
          </p>
        </div>

        <div className="px-4 py-3.5">
          <div className="text-xs font-medium text-zinc-500">Participants</div>
          <div className="text-xl font-semibold text-zinc-950 tabular-nums mt-0.5">
            {initialized ? metrics.participants.toLocaleString("en-IN") : "—"}
          </div>
          <p className="text-[11px] text-zinc-500 mt-1 tabular-nums">
            {initialized
              ? `${metrics.students} students, ${metrics.faculty} faculty, ${metrics.external} external`
              : "Loading…"}
          </p>
        </div>

        {metrics.budgetedEvents > 0 && (
          <div className="px-4 py-3.5">
            <div className="text-xs font-medium text-zinc-500">Est. Budget</div>
            <div className="text-xl font-semibold text-zinc-950 tabular-nums mt-0.5">
              {initialized ? `₹${metrics.estBudget.toLocaleString("en-IN")}` : "—"}
            </div>
            <p className="text-[11px] text-zinc-500 mt-1 tabular-nums">
              {initialized
                ? `${metrics.budgetedEvents} budgeted event${metrics.budgetedEvents !== 1 ? "s" : ""}`
                : "Loading…"}
            </p>
          </div>
        )}

        <div className="px-4 py-3.5">
          <div className="text-xs font-medium text-zinc-500">Actual Fund</div>
          <div className="text-xl font-semibold text-zinc-950 tabular-nums mt-0.5">
            {initialized ? `₹${metrics.actualFund.toLocaleString("en-IN")}` : "—"}
          </div>
          <p className="text-[11px] text-zinc-500 mt-1 tabular-nums">
            {initialized
              ? metrics.utilizationPct !== null
                ? `${metrics.utilizationPct}% of est. budget`
                : `${metrics.fundedEvents} funded event${metrics.fundedEvents !== 1 ? "s" : ""}`
              : "Loading…"}
          </p>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="p-4 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-sm print:hidden">
          {error}
        </div>
      )}

      {/* Unified Filter Toolbar + Register Table Container */}
      <div className="rounded-lg border border-zinc-200 bg-white overflow-hidden print:rounded-none print:border-0">
        {/* Compact Unified Filter Toolbar */}
        <div className="p-2.5 sm:px-3.5 border-b border-zinc-200 bg-white space-y-2 print:hidden">
          <div className="flex flex-col lg:flex-row lg:items-center gap-2">
            {/* Search */}
            <div className="relative flex-1 min-w-0">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400 pointer-events-none" />
              <input
                id="register-search"
                type="text"
                aria-label="Search events by title or reference number"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search title or ref #..."
                className="w-full pl-8 pr-7 py-1.5 text-xs rounded-md border border-zinc-200 bg-zinc-50/50 text-zinc-800 placeholder:text-zinc-400 outline-none focus:bg-white focus:border-zinc-400"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput("")}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Dropdowns + Dates Toggle */}
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5">
              {data?.availableAcademicYears && data.availableAcademicYears.length > 0 && (
                <select
                  id="register-academic-year"
                  aria-label="Filter by academic year"
                  value={filters.academicYear ?? ""}
                  onChange={(e) => updateFilter("academicYear", e.target.value || undefined)}
                  className={`text-xs rounded-md border px-2.5 py-1.5 outline-none cursor-pointer transition-colors ${
                    filters.academicYear
                      ? "border-indigo-300 bg-indigo-50/40 text-indigo-950 focus:border-indigo-500"
                      : "border-zinc-200 bg-white text-zinc-700 focus:border-zinc-400"
                  }`}
                >
                  <option value="">All Years</option>
                  {data.availableAcademicYears.map((y) => (
                    <option key={y} value={y}>
                      AY {y}
                    </option>
                  ))}
                </select>
              )}

              <select
                id="register-origin-type"
                aria-label="Filter by origin"
                value={filters.originType ?? ""}
                onChange={(e) =>
                  updateFilter(
                    "originType",
                    (e.target.value as "community" | "department" | "college") || undefined
                  )
                }
                className={`text-xs rounded-md border px-2.5 py-1.5 outline-none cursor-pointer transition-colors ${
                  filters.originType
                    ? "border-indigo-300 bg-indigo-50/40 text-indigo-950 focus:border-indigo-500"
                    : "border-zinc-200 bg-white text-zinc-700 focus:border-zinc-400"
                }`}
              >
                {ORIGIN_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>

              <select
                id="register-status"
                aria-label="Filter by status"
                value={filters.status ?? ""}
                onChange={(e) => updateFilter("status", e.target.value || undefined)}
                className={`text-xs rounded-md border px-2.5 py-1.5 outline-none cursor-pointer transition-colors ${
                  filters.status
                    ? "border-indigo-300 bg-indigo-50/40 text-indigo-950 focus:border-indigo-500"
                    : "border-zinc-200 bg-white text-zinc-700 focus:border-zinc-400"
                }`}
              >
                {STATUS_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setShowDates((prev) => !prev)}
                className={`px-2.5 py-1.5 rounded-md border text-xs font-medium transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  hasDateFilters
                    ? "border-indigo-300 bg-indigo-50/40 text-indigo-950"
                    : showDates
                      ? "border-zinc-400 bg-zinc-100 text-zinc-900"
                      : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                }`}
              >
                <Calendar className={`w-3.5 h-3.5 ${hasDateFilters ? "text-indigo-600" : "text-zinc-500"}`} />
                <span>Dates</span>
                {hasDateFilters && (
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-600" aria-hidden="true" />
                )}
              </button>

              {hasFilters && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="px-2 py-1.5 rounded-md text-xs font-medium text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Collapsible Date Range */}
          {(showDates || hasDateFilters) && (
            <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-zinc-200/70">
              <div className="flex items-center gap-2">
                <label htmlFor="register-start-date" className="text-[11px] font-medium text-zinc-500">
                  From
                </label>
                <input
                  id="register-start-date"
                  type="date"
                  value={filters.startDate ?? ""}
                  onChange={(e) => updateFilter("startDate", e.target.value || undefined)}
                  className="text-xs rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-zinc-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
              <div className="flex items-center gap-2">
                <label htmlFor="register-end-date" className="text-[11px] font-medium text-zinc-500">
                  To
                </label>
                <input
                  id="register-end-date"
                  type="date"
                  value={filters.endDate ?? ""}
                  onChange={(e) => updateFilter("endDate", e.target.value || undefined)}
                  className="text-xs rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-zinc-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
              {loading && (
                <span className="ml-auto text-[11px] text-zinc-400">Updating…</span>
              )}
            </div>
          )}
        </div>

        {/* Mobile List Rows (Edge-to-Edge) */}
        <div
          className={`md:hidden divide-y divide-zinc-100 print:hidden transition-opacity ${
            loading && initialized ? "opacity-60" : ""
          }`}
        >
          {!initialized && loading ? (
            <div className="px-4 py-10 text-center text-zinc-400 text-xs">
              Loading register…
            </div>
          ) : rows.length === 0 ? (
            <div className="px-4 py-10 text-center text-zinc-400 text-xs">
              No events match the current filters.
            </div>
          ) : (
            <>
              {sortedRows.map((row) => (
                <Link
                  key={row.id}
                  href={`/reports/events/${row.id}`}
                  className="block p-3.5 space-y-1.5 active:bg-zinc-100/70 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="font-mono text-[11px] font-semibold text-zinc-700"
                      title={
                        row.reference_number
                          ? undefined
                          : "Reference number is assigned upon Executive approval"
                      }
                    >
                      {row.reference_number ?? "—"}
                    </span>
                    <StatusBadge status={row.status} />
                  </div>
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-zinc-900 leading-snug">
                      {row.title}
                    </p>
                    <ChevronRight className="w-3.5 h-3.5 text-zinc-400 shrink-0 mt-0.5" />
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-500 tabular-nums">
                    <span>
                      {row.host_name}
                      {row.host_code ? ` (${row.host_code})` : ""}
                    </span>
                    <span>{format(parseISO(row.start_time), "dd MMM yyyy")}</span>
                    {(row.status === "completed" || row.total_participants > 0) && (
                      <span>{row.total_participants.toLocaleString("en-IN")} participants</span>
                    )}
                    {row.actual_fund_used > 0 && (
                      <span>₹{row.actual_fund_used.toLocaleString("en-IN")}</span>
                    )}
                  </div>
                </Link>
              ))}
              <div className="p-3.5 bg-zinc-50 border-t border-zinc-200 flex items-center justify-between text-xs font-semibold text-zinc-800 tabular-nums">
                <span>
                  Totals — {rows.length} event{rows.length !== 1 ? "s" : ""}
                </span>
                <span>
                  {metrics.participants.toLocaleString("en-IN")} · ₹
                  {metrics.actualFund.toLocaleString("en-IN")}
                </span>
              </div>
            </>
          )}
        </div>

        {/* Desktop & Print Ledger Table */}
        <div className="hidden md:block print:block overflow-x-auto print:overflow-visible">
          <table className="w-full text-xs border-collapse print:border print:border-zinc-400">
            <thead>
              <tr className="bg-zinc-50/90 border-b border-zinc-200 text-zinc-600 print:bg-zinc-100 print:text-zinc-950 print:text-[9.5px]">
                <th className="text-left px-3 py-2.5 font-semibold print:px-2 print:py-1.5 print:border print:border-zinc-400">
                  <button
                    type="button"
                    onClick={() => toggleSort("title")}
                    className="group inline-flex items-center gap-1 font-semibold hover:text-zinc-950 cursor-pointer print:cursor-default"
                  >
                    <span>Event</span>
                    <span className="print:hidden">
                      <SortIndicator column="title" sort={sort} />
                    </span>
                  </button>
                </th>
                {showAyColumn && (
                  <th className="text-left px-3 py-2.5 font-semibold whitespace-nowrap print:px-2 print:py-1.5 print:border print:border-zinc-400">
                    AY
                  </th>
                )}
                <th className="text-left px-3 py-2.5 font-semibold print:px-2 print:py-1.5 print:border print:border-zinc-400">
                  Host
                </th>
                <th className="text-left px-3 py-2.5 font-semibold whitespace-nowrap print:px-2 print:py-1.5 print:border print:border-zinc-400">
                  Category
                </th>
                <th className="text-left px-3 py-2.5 font-semibold whitespace-nowrap print:px-2 print:py-1.5 print:border print:border-zinc-400">
                  <button
                    type="button"
                    onClick={() => toggleSort("date")}
                    className="group inline-flex items-center gap-1 font-semibold hover:text-zinc-950 cursor-pointer print:cursor-default"
                  >
                    <span>Date</span>
                    <span className="print:hidden">
                      <SortIndicator column="date" sort={sort} />
                    </span>
                  </button>
                </th>
                <th className="text-right px-3 py-2.5 font-semibold whitespace-nowrap print:px-2 print:py-1.5 print:border print:border-zinc-400">
                  <button
                    type="button"
                    onClick={() => toggleSort("participants")}
                    className="group inline-flex items-center justify-end gap-1 font-semibold hover:text-zinc-950 cursor-pointer print:cursor-default"
                  >
                    <span>Participants</span>
                    <span className="print:hidden">
                      <SortIndicator column="participants" sort={sort} />
                    </span>
                  </button>
                </th>
                <th className="text-right px-3 py-2.5 font-semibold whitespace-nowrap print:px-2 print:py-1.5 print:border print:border-zinc-400">
                  <button
                    type="button"
                    onClick={() => toggleSort("fund")}
                    className="group inline-flex items-center justify-end gap-1 font-semibold hover:text-zinc-950 cursor-pointer print:cursor-default"
                  >
                    <span>Funding</span>
                    <span className="print:hidden">
                      <SortIndicator column="fund" sort={sort} />
                    </span>
                  </button>
                </th>
                <th className="text-left px-3 py-2.5 font-semibold whitespace-nowrap print:px-2 print:py-1.5 print:border print:border-zinc-400">
                  Status
                </th>
              </tr>
            </thead>
            <tbody
              className={`divide-y divide-zinc-100 print:divide-zinc-300 transition-opacity ${
                loading && initialized ? "opacity-60" : ""
              }`}
            >
              {!initialized && loading ? (
                <tr>
                  <td colSpan={showAyColumn ? 8 : 7} className="px-3 py-12 text-center text-zinc-400 text-xs">
                    Loading register…
                  </td>
                </tr>
              ) : sortedRows.length === 0 ? (
                <tr>
                  <td colSpan={showAyColumn ? 8 : 7} className="px-3 py-12 text-center text-zinc-400 text-xs">
                    No events match the current filters.
                  </td>
                </tr>
              ) : (
                sortedRows.map((row) => (
                  <tr
                    key={row.id}
                    onClick={() => router.push(`/reports/events/${row.id}`)}
                    className="group hover:bg-zinc-50/90 transition-colors cursor-pointer print:cursor-default print:hover:bg-transparent print:text-[9.5px]"
                  >
                    <td className="px-3 py-2.5 align-top print:px-2 print:py-1 print:border print:border-zinc-300">
                      <Link
                        href={`/reports/events/${row.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="block text-zinc-900 font-medium leading-snug group-hover:text-indigo-600 focus-visible:text-indigo-600 focus-visible:underline focus-visible:outline-none transition-colors print:text-zinc-900 print:no-underline"
                      >
                        {row.title}
                      </Link>
                      <div
                        className="font-mono text-[11px] text-zinc-500 mt-0.5 print:text-[8.5px] print:text-zinc-600"
                        title={
                          row.reference_number
                            ? undefined
                            : "Reference number is assigned upon Executive approval"
                        }
                      >
                        {row.reference_number ?? "—"}
                      </div>
                    </td>
                    {showAyColumn && (
                      <td className="px-3 py-2.5 text-zinc-500 whitespace-nowrap tabular-nums align-top print:px-2 print:py-1 print:border print:border-zinc-300 print:text-zinc-900">
                        {row.academic_year ?? "—"}
                      </td>
                    )}
                    <td className="px-3 py-2.5 text-zinc-600 leading-snug align-top print:px-2 print:py-1 print:border print:border-zinc-300 print:text-zinc-900">
                      <span>{row.host_name}</span>
                      {row.host_code && (
                        <span className="ml-1 font-mono text-[10px] text-zinc-400 print:text-zinc-600 print:text-[9px]">
                          ({row.host_code})
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-zinc-600 capitalize whitespace-nowrap align-top print:px-2 print:py-1 print:border print:border-zinc-300 print:text-zinc-900">
                      {row.category.replace(/_/g, " ")}
                    </td>
                    <td className="px-3 py-2.5 text-zinc-600 whitespace-nowrap tabular-nums align-top print:px-2 print:py-1 print:border print:border-zinc-300 print:text-zinc-900">
                      {format(parseISO(row.start_time), "dd MMM yyyy")}
                    </td>
                    <td className="px-3 py-2.5 text-right text-zinc-800 tabular-nums align-top print:px-2 print:py-1 print:border print:border-zinc-300 print:text-zinc-900">
                      {row.status === "completed" || row.total_participants > 0 ? (
                        row.total_participants.toLocaleString("en-IN")
                      ) : (
                        <span className="text-zinc-400 print:text-zinc-600">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums align-top print:px-2 print:py-1 print:border print:border-zinc-300 print:text-zinc-900">
                      {row.actual_fund_used > 0 || row.estimated_budget > 0 ? (
                        <div>
                          <div className="text-zinc-800 font-medium print:text-zinc-900">
                            {row.actual_fund_used > 0
                              ? `₹${row.actual_fund_used.toLocaleString("en-IN")}`
                              : "—"}
                          </div>
                          {row.estimated_budget > 0 && (
                            <div className="text-[10px] text-zinc-400 print:text-zinc-600">
                              Est. ₹{row.estimated_budget.toLocaleString("en-IN")}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-zinc-400 print:text-zinc-600">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap align-top print:px-2 print:py-1 print:border print:border-zinc-300">
                      <div className="flex items-center justify-between gap-2">
                        <StatusBadge status={row.status} />
                        <ChevronRight className="w-3.5 h-3.5 text-indigo-400 opacity-0 group-hover:opacity-100 transition-opacity print:hidden" />
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {sortedRows.length > 0 && (
              <tfoot>
                <TotalsRow rows={sortedRows} showAy={showAyColumn} />
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Print-Only Institutional Sign-Off Footer */}
      <div className="hidden print:flex justify-between items-end pt-8 text-[10px] text-zinc-800">
        <div className="w-56">
          <div className="border-t border-zinc-800 pt-1 font-medium">
            Verified by (IQAC / Coordinator)
          </div>
          <div className="text-[9px] text-zinc-500 mt-0.5">Name, Signature &amp; Date</div>
        </div>
        <div className="text-[9px] text-zinc-500 text-center">
          System-generated institutional register · SaveSlot
        </div>
        <div className="w-56 text-right">
          <div className="border-t border-zinc-800 pt-1 font-medium">
            Approved by (Principal / Vice Principal)
          </div>
          <div className="text-[9px] text-zinc-500 mt-0.5">Signature &amp; Institutional Seal</div>
        </div>
      </div>
    </div>
  );
}
