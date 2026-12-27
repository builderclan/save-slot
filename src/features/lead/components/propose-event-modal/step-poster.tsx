"use client";

import { useState } from "react";
import Image from "next/image";
import {
  AlertCircle,
  ImageIcon,
  IndianRupee,
  Link as LinkIcon,
  Plus,
  Trash2,
  UserPlus,
} from "lucide-react";
import { Select } from "@/components/ui/select";
import { EventMentorInput, FUNDING_SOURCES, PRESET_COVERS } from "./types";

interface StepPosterProps {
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
  errors?: Record<string, string>;
  onClearError?: (field: string) => void;
}

export function StepPoster({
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
  errors = {},
  onClearError,
}: StepPosterProps) {
  const [mentorKeys, setMentorKeys] = useState<string[]>(() =>
    mentors.map((_, i) => `mentor-init-${i}`)
  );
  const isPresetCover = PRESET_COVERS.some((c) => c.url === coverImageUrl);
  const [showCustomCover, setShowCustomCover] = useState(
    Boolean(coverImageUrl) && !isPresetCover
  );

  const addMentor = () => {
    setMentorKeys((prev) => [
      ...prev,
      `mentor-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    ]);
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
      onClearError?.("estimatedBudget");
    }
  };

  const registrationField = (
    <div>
      <label
        htmlFor="propose-registration-url"
        className="flex items-center justify-between text-xs font-medium text-zinc-900 mb-2"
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
        aria-invalid={Boolean(errors.registrationUrl)}
        value={registrationUrl}
        onChange={(e) => {
          setRegistrationUrl(e.target.value);
          onClearError?.("registrationUrl");
        }}
        placeholder="https://forms.gle/…"
        className={`w-full h-10 px-4 rounded-lg border bg-white text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-none transition-colors ${
          errors.registrationUrl
            ? "border-rose-600 bg-rose-50/30 focus-visible:ring-2 focus-visible:ring-rose-500/20"
            : "border-zinc-200 focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20"
        }`}
      />
      {errors.registrationUrl && (
        <p role="alert" className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-700">
          <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>{errors.registrationUrl}</span>
        </p>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Row 1: Funding Source paired with Registration Link (when No Cost) or Budget */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
        <Select
          label="Planned Funding Source"
          value={fundingSource}
          onChange={handleFundingSourceChange}
          options={FUNDING_SOURCES.map((src) => ({ value: src, label: src }))}
        />

        {isNoCost ? (
          registrationField
        ) : (
          <div>
            <label
              htmlFor="propose-estimated-budget"
              className="flex items-center gap-1.5 text-xs font-medium text-zinc-900 mb-2"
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
              aria-invalid={Boolean(errors.estimatedBudget)}
              value={estimatedBudget}
              onChange={(e) => {
                setEstimatedBudget(e.target.value);
                onClearError?.("estimatedBudget");
              }}
              placeholder="0"
              className={`w-full h-10 px-4 rounded-lg border bg-white text-sm text-zinc-900 focus-visible:outline-none transition-colors ${
                errors.estimatedBudget
                  ? "border-rose-600 bg-rose-50/30 focus-visible:ring-2 focus-visible:ring-rose-500/20"
                  : "border-zinc-200 focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20"
              }`}
            />
            {errors.estimatedBudget && (
              <p role="alert" className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-700">
                <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>{errors.estimatedBudget}</span>
              </p>
            )}
          </div>
        )}
      </div>

      {!isNoCost && registrationField}

      {/* Planned Mentors / Resource Persons */}
      <div className="p-4 rounded-lg border border-zinc-200 bg-white space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <UserPlus className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
            <span className="text-xs font-medium text-zinc-900">
              Planned Mentors / Resource Persons
            </span>
          </div>
          <button
            type="button"
            onClick={addMentor}
            className="h-8 px-2 rounded-lg border border-zinc-200 hover:bg-zinc-50 text-xs font-medium text-zinc-700 flex items-center gap-1 cursor-pointer transition-colors active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
          >
            <Plus className="w-3 h-3" aria-hidden="true" />
            <span>Add Mentor</span>
          </button>
        </div>

        {mentors.length === 0 ? (
          <p className="text-[11px] text-zinc-500">
            Optional: add expected external/internal speakers now.
          </p>
        ) : (
          <div className="space-y-2">
            {mentors.map((mentor, index) => (
              <div
                key={mentorKeys[index] ?? `mentor-fallback-${index}`}
                className="p-2 rounded-lg border border-zinc-200 bg-zinc-50/70 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
              >
                <input
                  type="text"
                  name={`mentor-name-${index}`}
                  aria-label={`Mentor ${index + 1} name`}
                  value={mentor.name}
                  onChange={(e) => updateMentor(index, { name: e.target.value })}
                  placeholder="Speaker Name…"
                  className="sm:col-span-3 h-8 px-2 rounded-lg border border-zinc-200 bg-white text-xs text-zinc-900 focus-visible:outline-none focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20"
                />
                <input
                  type="text"
                  name={`mentor-role-${index}`}
                  aria-label={`Mentor ${index + 1} designation`}
                  value={mentor.roleTitle}
                  onChange={(e) => updateMentor(index, { roleTitle: e.target.value })}
                  placeholder="Designation…"
                  className="sm:col-span-3 h-8 px-2 rounded-lg border border-zinc-200 bg-white text-xs text-zinc-900 focus-visible:outline-none focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20"
                />
                <input
                  type="text"
                  name={`mentor-org-${index}`}
                  aria-label={`Mentor ${index + 1} organization`}
                  value={mentor.organization}
                  onChange={(e) => updateMentor(index, { organization: e.target.value })}
                  placeholder="Organization…"
                  className="sm:col-span-3 h-8 px-2 rounded-lg border border-zinc-200 bg-white text-xs text-zinc-900 focus-visible:outline-none focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20"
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
                  className="sm:col-span-2 h-8 px-2 rounded-lg border border-zinc-200 bg-white text-xs text-zinc-900 focus-visible:outline-none focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20"
                >
                  <option value="external">External</option>
                  <option value="internal">Internal</option>
                </select>
                <button
                  type="button"
                  onClick={() => removeMentor(index)}
                  className="sm:col-span-1 h-8 w-8 text-zinc-400 hover:text-rose-600 flex items-center justify-center cursor-pointer rounded-lg mx-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
                  aria-label={`Remove mentor ${index + 1}`}
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
        {errors.mentors && (
          <p role="alert" className="flex items-center gap-1 text-[11px] font-medium text-rose-700">
            <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>{errors.mentors}</span>
          </p>
        )}
      </div>

      {/* Event Poster / Cover (custom URL collapsed by default) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-medium text-zinc-900">
            <ImageIcon className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
            <span>Event Poster / Cover</span>
          </span>
          <button
            type="button"
            onClick={() => setShowCustomCover((prev) => !prev)}
            className="h-6 px-2 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-[11px] font-medium text-zinc-600 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
          >
            {showCustomCover ? "Hide URL" : "Custom URL"}
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {PRESET_COVERS.map((cov) => (
            <button
              key={cov.url}
              type="button"
              onClick={() => setCoverImageUrl(cov.url)}
              className={`relative h-12 rounded-lg overflow-hidden border-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
                coverImageUrl === cov.url
                  ? "border-zinc-900"
                  : "border-transparent opacity-80 hover:opacity-100"
              }`}
            >
              <Image
                src={cov.url}
                alt={cov.name}
                fill
                sizes="200px"
                className="object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/80 via-zinc-950/20 to-transparent flex items-end px-2 py-1 text-[11px] font-medium text-white truncate">
                {cov.name}
              </div>
            </button>
          ))}
        </div>

        {showCustomCover && (
          <input
            id="propose-cover-url"
            name="coverImageUrl"
            type="url"
            value={coverImageUrl}
            onChange={(e) => setCoverImageUrl(e.target.value)}
            placeholder="https://… (paste image URL)"
            className="w-full h-8 px-3 rounded-lg border border-zinc-200 bg-white text-xs font-mono text-zinc-700 placeholder:text-zinc-400 placeholder:font-sans focus-visible:outline-none focus-visible:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20"
          />
        )}
      </div>
    </div>
  );
}
