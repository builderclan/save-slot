"use client";

import { AlertCircle, Building2, Users } from "lucide-react";
import { Department, EventCategory } from "@/types/database";
import { Select } from "@/components/ui/select";
import { CATEGORIES } from "./types";

interface StepBasicsProps {
  originType: "community" | "department";
  setOriginType: (value: "community" | "department") => void;
  canChooseCommunity: boolean;
  canChooseDepartment: boolean;
  hostCommunityId: string;
  setHostCommunityId: (id: string) => void;
  hostDepartmentId: string;
  setHostDepartmentId: (id: string) => void;
  leadCommunities: Array<{ id: string; name: string; slug: string; code?: string; scope?: string }>;
  teamDepartments: Array<{ id: string; name: string; code: string }>;
  departments: Department[];
  originLabel: string;
  title: string;
  setTitle: (value: string) => void;
  category: EventCategory;
  setCategory: (value: EventCategory) => void;
  description: string;
  setDescription: (value: string) => void;
  errors?: Record<string, string>;
  onFieldChange: (field?: string) => void;
}

export function StepBasics({
  originType,
  setOriginType,
  canChooseCommunity,
  canChooseDepartment,
  hostCommunityId,
  setHostCommunityId,
  hostDepartmentId,
  setHostDepartmentId,
  leadCommunities,
  teamDepartments,
  departments,
  originLabel,
  title,
  setTitle,
  category,
  setCategory,
  description,
  setDescription,
  errors = {},
  onFieldChange,
}: StepBasicsProps) {
  const canSwitchOrigin = canChooseCommunity && canChooseDepartment;
  const hasMultipleCommunityChoices = originType === "community" && leadCommunities.length > 1;
  const deptChoices =
    teamDepartments.length > 0
      ? teamDepartments
      : departments.filter((d) => d.id === hostDepartmentId);
  const hasMultipleDepartmentChoices = originType === "department" && deptChoices.length > 1;
  const needsHostControls =
    canSwitchOrigin || hasMultipleCommunityChoices || hasMultipleDepartmentChoices;

  const trimmedDescriptionLen = description.trim().length;

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Event Title */}
      <div>
        <label
          htmlFor="propose-event-title"
          className="block text-xs font-semibold text-zinc-900 mb-1.5"
        >
          Event Title{" "}
          <span className="hidden sm:inline text-zinc-400 font-normal">
            (clear, recognizable name)
          </span>
        </label>
        <input
          id="propose-event-title"
          name="title"
          type="text"
          required
          autoComplete="off"
          value={title}
          aria-invalid={Boolean(errors.title)}
          onChange={(e) => {
            setTitle(e.target.value);
            onFieldChange("title");
          }}
          placeholder="e.g. Systems Programming Workshop & Hack…"
          className={`w-full h-10 px-4 rounded-lg border bg-white text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-none transition-colors ${
            errors.title
              ? "border-rose-600 bg-rose-50/30 focus-visible:ring-2 focus-visible:ring-rose-500/20"
              : "border-zinc-200 focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20"
          }`}
        />
        {errors.title && (
          <p role="alert" className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-700">
            <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>{errors.title}</span>
          </p>
        )}
      </div>

      {/* Category & Compact Host */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4 items-start">
        <Select
          label="Category"
          value={category}
          onChange={(val) => {
            setCategory(val as EventCategory);
            onFieldChange();
          }}
          options={CATEGORIES.map((c) => ({ value: c, label: c }))}
        />

        {!needsHostControls && (
          <div>
            <span className="block text-xs font-semibold text-zinc-900 mb-1.5">
              Primary Host
            </span>
            <div className="px-3.5 py-2 sm:py-2.5 rounded-xl border border-zinc-200/80 bg-zinc-50/70 text-xs font-medium text-zinc-700 flex items-center gap-2 min-h-[38px]">
              {originType === "department" ? (
                <Building2 className="w-3.5 h-3.5 text-teal-600 shrink-0" aria-hidden="true" />
              ) : (
                <Users className="w-3.5 h-3.5 text-indigo-600 shrink-0" aria-hidden="true" />
              )}
              <span className="truncate">{originLabel}</span>
            </div>
          </div>
        )}
      </div>

      {/* Host Origin & Primary Host Selector (only when user has choices) */}
      {needsHostControls && (
        <div className="p-3.5 rounded-xl border border-zinc-200/80 bg-zinc-50/70 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="block text-xs font-semibold text-zinc-900">
                Primary Host
              </span>
              <span className="text-[11px] text-zinc-500">
                Routes approval to your Faculty-in-Charge or Head of Department
              </span>
            </div>

            {canSwitchOrigin && (
              <div
                role="group"
                aria-label="Event origin type"
                className="inline-flex rounded-lg border border-zinc-200 bg-white p-0.5 text-xs shrink-0 self-start"
              >
                <button
                  type="button"
                  onClick={() => {
                    setOriginType("community");
                    onFieldChange();
                  }}
                  className={`px-2.5 py-1 rounded-md font-medium flex items-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
                    originType === "community"
                      ? "bg-indigo-600 text-white shadow-2xs"
                      : "text-zinc-600 hover:text-zinc-900"
                  }`}
                >
                  <Users className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Community</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOriginType("department");
                    onFieldChange();
                  }}
                  className={`px-2.5 py-1 rounded-md font-medium flex items-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40 ${
                    originType === "department"
                      ? "bg-teal-600 text-white shadow-2xs"
                      : "text-zinc-600 hover:text-zinc-900"
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Department</span>
                </button>
              </div>
            )}
          </div>

          {originType === "community" && leadCommunities.length > 0 && (
            <Select
              label="Hosting Club / Community"
              value={hostCommunityId}
              onChange={(val) => {
                setHostCommunityId(val);
                onFieldChange();
              }}
              options={leadCommunities.map((c) => ({
                value: c.id,
                label: c.code ? `[${c.code}] ${c.name} (${c.scope || "internal"})` : c.name,
              }))}
            />
          )}

          {originType === "department" && deptChoices.length > 0 && (
            <Select
              label="Hosting Department"
              value={hostDepartmentId}
              onChange={(val) => {
                setHostDepartmentId(val);
                onFieldChange();
              }}
              options={deptChoices.map((d) => ({
                value: d.id,
                label: `[${d.code}] ${d.name}`,
              }))}
            />
          )}
        </div>
      )}

      {/* Description */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label
            htmlFor="propose-event-description"
            className="block text-xs font-semibold text-zinc-900"
          >
            Event Description
          </label>
          <span
            className={`text-[11px] tabular-nums ${
              trimmedDescriptionLen > 0 && trimmedDescriptionLen < 10
                ? "text-amber-600 font-medium"
                : "text-zinc-400"
            }`}
          >
            {trimmedDescriptionLen < 10
              ? `${trimmedDescriptionLen}/10 min characters`
              : `${trimmedDescriptionLen} characters · Visible on notice board`}
          </span>
        </div>
        <textarea
          id="propose-event-description"
          name="description"
          required
          rows={4}
          value={description}
          aria-invalid={Boolean(errors.description)}
          onChange={(e) => {
            setDescription(e.target.value);
            onFieldChange("description");
          }}
          placeholder="Outline what attendees will learn or experience, prerequisites, schedule highlights, and key speakers…"
          className={`w-full px-4 py-2 rounded-lg border bg-white text-sm leading-relaxed text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-none transition-colors resize-none ${
            errors.description
              ? "border-rose-600 bg-rose-50/30 focus-visible:ring-2 focus-visible:ring-rose-500/20"
              : "border-zinc-200 focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20"
          }`}
        />
        {errors.description && (
          <p role="alert" className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-700">
            <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>{errors.description}</span>
          </p>
        )}
      </div>
    </div>
  );
}
