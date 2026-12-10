"use client";

import { useState } from "react";
import Image from "next/image";
import {
  Calendar,
  Clock,
  ImageIcon,
  IndianRupee,
  Link as LinkIcon,
  MapPin,
  Plus,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { format } from "date-fns";
import { CategoryBadge } from "@/features/events";
import { EventCategory, Venue } from "@/types/database";
import { Select } from "@/components/ui/select";
import { EventMentorInput, FUNDING_SOURCES, PRESET_COVERS } from "./types";

interface StepPosterProps {
  title: string;
  description: string;
  category: EventCategory;
  dateStr: string;
  startTimeStr: string;
  endTimeStr: string;
  isOvernight?: boolean;
  selectedVenue?: Venue;
  targetAudience: string[];
  originLabel: string;
  coHostCount: number;
  estimatedBudget: string;
  setEstimatedBudget: (val: string) => void;
  fundingSource: string;
  setFundingSource: (val: string) => void;
  mentors: EventMentorInput[];
  setMentors: (mentors: EventMentorInput[]) => void;
  coverImageUrl: string;
  setCoverImageUrl: (url: string) => void;
  registrationUrl: string;
  setRegistrationUrl: (url: string) => void;
}

export function StepPoster({
  title,
  description,
  category,
  dateStr,
  startTimeStr,
  endTimeStr,
  isOvernight = false,
  selectedVenue,
  targetAudience,
  originLabel,
  coHostCount,
  estimatedBudget,
  setEstimatedBudget,
  fundingSource,
  setFundingSource,
  mentors,
  setMentors,
  coverImageUrl,
  setCoverImageUrl,
  registrationUrl,
  setRegistrationUrl,
}: StepPosterProps) {
  const [mentorKeys, setMentorKeys] = useState<string[]>(() =>
    mentors.map((_, i) => `mentor-init-${i}`)
  );

  const addMentor = () => {
    setMentorKeys((prev) => [...prev, `mentor-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`]);
    setMentors([
      ...mentors,
      { name: "", roleTitle: "", organization: "", mentorType: "external" },
    ]);
  };

  const updateMentor = (index: number, patch: Partial<EventMentorInput>) => {
    setMentors(mentors.map((m, i) => (i === index ? { ...m, ...patch } : m)));
  };

  const removeMentor = (index: number) => {
    setMentorKeys((prev) => prev.filter((_, i) => i !== index));
    setMentors(mentors.filter((_, i) => i !== index));
  };

  const isNoCost = fundingSource === "No Cost";

  const handleFundingSourceChange = (val: string) => {
    setFundingSource(val);
    if (val === "No Cost") {
      setEstimatedBudget("0");
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Funding Source & Estimated Budget (only shown when funded) */}
      <div
        className={`grid grid-cols-1 ${
          isNoCost ? "" : "sm:grid-cols-2"
        } gap-3.5 p-3.5 rounded-xl border border-zinc-200/80 bg-zinc-50/60`}
      >
        <Select
          label="Planned Funding Source"
          value={fundingSource}
          onChange={handleFundingSourceChange}
          options={FUNDING_SOURCES.map((src) => ({ value: src, label: src }))}
        />

        {!isNoCost && (
          <div>
            <label
              htmlFor="propose-estimated-budget"
              className="block text-xs font-semibold text-zinc-900 mb-1.5 flex items-center gap-1.5"
            >
              <IndianRupee className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
              <span>Estimated Budget (INR)</span>
            </label>
            <input
              id="propose-estimated-budget"
              name="estimatedBudget"
              type="number"
              inputMode="numeric"
              min="0"
              step="100"
              value={estimatedBudget}
              onChange={(e) => setEstimatedBudget(e.target.value)}
              placeholder="0"
              className="w-full px-3 py-2 rounded-xl border border-zinc-200/90 bg-white text-xs text-zinc-900 focus-visible:outline-none focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20"
            />
          </div>
        )}
      </div>

      {/* Planned Mentors / Resource Persons */}
      <div className="p-3.5 rounded-xl border border-zinc-200/80 bg-white space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <UserPlus className="w-3.5 h-3.5 text-indigo-600" />
            <span className="text-xs font-semibold text-zinc-900">
              Planned Mentors / Resource Persons
            </span>
          </div>
          <button
            type="button"
            onClick={addMentor}
            className="px-2.5 py-1 rounded-lg border border-zinc-200 hover:bg-zinc-50 text-[11px] font-medium text-zinc-700 flex items-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
          >
            <Plus className="w-3 h-3" aria-hidden="true" />
            <span>Add Mentor</span>
          </button>
        </div>

        {mentors.length === 0 ? (
          <p className="text-[11px] text-zinc-400">
            Optional: add expected external/internal speakers now; confirmed details are finalized in your post-event report.
          </p>
        ) : (
          <div className="space-y-2">
            {mentors.map((mentor, index) => (
              <div
                key={mentorKeys[index] ?? `mentor-fallback-${index}`}
                className="p-2.5 rounded-xl border border-zinc-200/80 bg-zinc-50/70 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
              >
                <input
                  type="text"
                  name={`mentor-name-${index}`}
                  aria-label={`Mentor ${index + 1} name`}
                  value={mentor.name}
                  onChange={(e) => updateMentor(index, { name: e.target.value })}
                  placeholder="Speaker Name…"
                  className="sm:col-span-3 px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-white text-xs text-zinc-900 focus-visible:outline-none focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20"
                />
                <input
                  type="text"
                  name={`mentor-role-${index}`}
                  aria-label={`Mentor ${index + 1} designation`}
                  value={mentor.roleTitle}
                  onChange={(e) => updateMentor(index, { roleTitle: e.target.value })}
                  placeholder="Designation…"
                  className="sm:col-span-3 px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-white text-xs text-zinc-900 focus-visible:outline-none focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20"
                />
                <input
                  type="text"
                  name={`mentor-org-${index}`}
                  aria-label={`Mentor ${index + 1} organization`}
                  value={mentor.organization}
                  onChange={(e) => updateMentor(index, { organization: e.target.value })}
                  placeholder="Organization…"
                  className="sm:col-span-3 px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-white text-xs text-zinc-900 focus-visible:outline-none focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20"
                />
                <select
                  name={`mentor-type-${index}`}
                  aria-label={`Mentor ${index + 1} type`}
                  value={mentor.mentorType}
                  onChange={(e) =>
                    updateMentor(index, {
                      mentorType: e.target.value === "internal" ? "internal" : "external",
                    })
                  }
                  className="sm:col-span-2 px-2 py-1.5 rounded-lg border border-zinc-200 bg-white text-xs text-zinc-900 focus-visible:outline-none focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20"
                >
                  <option value="external">External</option>
                  <option value="internal">Internal</option>
                </select>
                <button
                  type="button"
                  onClick={() => removeMentor(index)}
                  className="sm:col-span-1 p-1.5 text-zinc-400 hover:text-rose-600 flex justify-center cursor-pointer rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
                  aria-label={`Remove mentor ${index + 1}`}
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Preset Cover Selector */}
      <div>
        <label
          htmlFor="propose-cover-url"
          className="block text-xs font-semibold text-zinc-900 mb-1.5 flex items-center justify-between"
        >
          <span className="flex items-center gap-1.5">
            <ImageIcon className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
            <span>Event Poster / Cover</span>
          </span>
          <span className="text-[11px] text-zinc-400 font-normal">Choose preset or paste URL</span>
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-2">
          {PRESET_COVERS.map((cov) => (
            <button
              key={cov.url}
              type="button"
              onClick={() => setCoverImageUrl(cov.url)}
              className={`relative h-16 sm:h-18 rounded-xl overflow-hidden border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
                coverImageUrl === cov.url
                  ? "border-indigo-600 ring-2 ring-indigo-600/30 shadow-xs"
                  : "border-zinc-200/90 hover:border-zinc-400 opacity-75 hover:opacity-100"
              }`}
            >
              <Image
                src={cov.url}
                alt={cov.name}
                fill
                sizes="200px"
                className="object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/80 via-zinc-950/30 to-transparent flex items-end p-2 text-[10px] font-medium text-white">
                {cov.name}
              </div>
            </button>
          ))}
        </div>
        <input
          id="propose-cover-url"
          name="coverImageUrl"
          type="url"
          value={coverImageUrl}
          onChange={(e) => setCoverImageUrl(e.target.value)}
          placeholder="https://… (or choose from presets above)"
          className="w-full px-3.5 py-2 rounded-xl border border-zinc-200/90 bg-white text-xs font-mono text-zinc-700 placeholder:text-zinc-400 placeholder:font-sans focus-visible:outline-none focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20 shadow-2xs transition-colors"
        />
      </div>

      {/* External Registration Link */}
      <div>
        <label
          htmlFor="propose-registration-url"
          className="block text-xs font-semibold text-zinc-900 mb-1.5 flex items-center justify-between"
        >
          <span className="flex items-center gap-1.5">
            <LinkIcon className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
            <span>Registration / RSVP Link</span>
          </span>
          <span className="text-[11px] text-zinc-400 font-normal">Optional</span>
        </label>
        <input
          id="propose-registration-url"
          name="externalRegistrationUrl"
          type="url"
          value={registrationUrl}
          onChange={(e) => setRegistrationUrl(e.target.value)}
          placeholder="https://forms.gle/… or https://luma.com/…"
          className="w-full px-3.5 py-2 rounded-xl border border-zinc-200/90 bg-white text-xs text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-none focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20 shadow-2xs transition-colors"
        />
      </div>

      {/* Proposal Summary Card */}
      <div className="p-3.5 sm:p-4 rounded-xl border border-zinc-200/90 bg-zinc-50/60 space-y-2.5 shadow-2xs">
        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-zinc-500">
          <span>Proposal Summary</span>
          <span className="text-zinc-700">
            {originLabel}
            {coHostCount > 0 ? ` + ${coHostCount} co-host${coHostCount === 1 ? "" : "s"}` : ""}
          </span>
        </div>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h4 className="text-sm font-semibold text-zinc-900">{title}</h4>
            <p className="text-xs text-zinc-500 mt-0.5 line-clamp-2">{description}</p>
          </div>
          <CategoryBadge category={category} size="sm" />
        </div>
        <div className="pt-2 border-t border-zinc-200/80 flex items-center gap-2.5 sm:gap-4 text-xs text-zinc-600 flex-wrap">
          <div className="flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-zinc-400" />
            <span>
              {dateStr ? format(new Date(`${dateStr}T12:00:00`), "EEE, MMM d, yyyy") : "Date TBD"}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-zinc-400" />
            <span>
              {startTimeStr && endTimeStr
                ? `${format(new Date(`2000-01-01T${startTimeStr}`), "h:mm a")} – ${format(new Date(`2000-01-01T${endTimeStr}`), "h:mm a")}${isOvernight ? " (+1d)" : ""}`
                : "Time TBD"}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-zinc-400" />
            <span>{selectedVenue?.name || "Venue TBD"}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-indigo-500" />
            <span className="font-medium text-indigo-700">{targetAudience.join(", ")}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
