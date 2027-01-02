"use client";

import { useState } from "react";
import { addDays, format } from "date-fns";
import { AlertTriangle, CalendarPlus } from "lucide-react";
import { Select } from "@/components/ui/select";
import { Modal } from "@/components/ui/modal";
import { CATEGORIES, PRESET_COVERS } from "@/features/lead/components/propose-event-modal/types";
import { EventCategory, UserProfile, Venue } from "@/types/database";
import { CollegeCollisionItem, principalApi } from "../api";
import { ApiException } from "@/lib/api-client";
import { DEFAULT_LEAD_TIME_DAYS } from "@/lib/conflicts/constants";

interface PrincipalCollegeEventModalProps {
  venues: Venue[];
  staffUsers: UserProfile[];
  leadTimeDays?: number;
  onClose: () => void;
  onSuccess: (eventTitle: string, bumpedCount: number) => void;
}

export function PrincipalCollegeEventModal({
  venues,
  staffUsers,
  leadTimeDays = DEFAULT_LEAD_TIME_DAYS,
  onClose,
  onSuccess,
}: PrincipalCollegeEventModalProps) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<EventCategory>("Academic");
  const [venueId, setVenueId] = useState(venues[0]?.id || "");
  const [dateStr, setDateStr] = useState(format(addDays(new Date(), 10), "yyyy-MM-dd"));
  const [startTimeStr, setStartTimeStr] = useState("10:00");
  const [endTimeStr, setEndTimeStr] = useState("13:00");
  const [coordinatorId, setCoordinatorId] = useState("");
  const [estimatedBudget, setEstimatedBudget] = useState("0");
  const [description, setDescription] = useState("");

  const [needsLeadOverride, setNeedsLeadOverride] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");
  const [pendingCollisions, setPendingCollisions] = useState<CollegeCollisionItem[]>([]);
  const [rescheduleReason, setRescheduleReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (
    e: React.FormEvent,
    confirmLeadOverride = needsLeadOverride,
    confirmedBumpIds: string[] = pendingCollisions.map((c) => c.id)
  ) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const start = new Date(`${dateStr}T${startTimeStr}:00`);
    let end = new Date(`${dateStr}T${endTimeStr}:00`);
    if (endTimeStr <= startTimeStr) {
      end = addDays(end, 1);
    }

    try {
      const res = await principalApi.createCollegeEvent({
        title: title.trim(),
        category,
        targetAudience: ["All Students"],
        venueId,
        startTime: start.toISOString(),
        endTime: end.toISOString(),
        description: description.trim(),
        coverImageUrl: PRESET_COVERS[2].url,
        externalRegistrationUrl: null,
        estimatedBudget: Number(estimatedBudget) || 0,
        fundingSource: "College Fund",
        coordinatorId: coordinatorId || null,
        mentors: [],
        overrideLeadTime: confirmLeadOverride,
        overrideReason: overrideReason.trim() || null,
        forceRescheduleEventIds: confirmedBumpIds,
        rescheduleReason: rescheduleReason.trim() || null,
      });

      onSuccess(res.event.title, res.bumpedEventIds?.length || 0);
    } catch (err: unknown) {
      if (err instanceof ApiException && err.data && typeof err.data === "object") {
        const data = err.data as {
          code?: string;
          collisions?: CollegeCollisionItem[];
          error?: string;
        };
        if (data.code === "LEAD_TIME_OVERRIDE_REQUIRED") {
          setNeedsLeadOverride(true);
          setError(
            data.error ||
              `Requires ${leadTimeDays}-day notice policy override confirmation.`,
          );
          setSubmitting(false);
          return;
        }
        if (data.code === "COLLEGE_COLLISION_CONFIRM_REQUIRED" && Array.isArray(data.collisions)) {
          setPendingCollisions(data.collisions);
          setError(data.error || "Slot overlaps existing Department/Community bookings.");
          setSubmitting(false);
          return;
        }
      }
      setError(err instanceof Error ? err.message : "Failed to publish College event");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="New College Event"
      description="Publishes right away with a College reference number."
      maxWidth="xl"
      disabled={submitting}
      icon={
        <div className="w-8 h-8 rounded-lg bg-zinc-100 border border-zinc-200 flex items-center justify-center text-zinc-700">
          <CalendarPlus className="w-4 h-4" aria-hidden="true" />
        </div>
      }
    >
      <form onSubmit={(e) => handleSubmit(e)} className="space-y-4">
        <div className="max-h-[65vh] overflow-y-auto pr-1 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label htmlFor="college-event-title" className="block text-xs font-medium text-zinc-500 mb-1.5">
              Event title
            </label>
            <input
              id="college-event-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. AISAT Annual Convocation 2026"
              className="w-full h-10 px-3 rounded-xl border border-zinc-200 bg-white text-sm text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-zinc-900 transition-colors"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Category"
              value={category}
              onChange={(v) => setCategory(v as EventCategory)}
              options={CATEGORIES.map((c) => ({ value: c, label: c }))}
            />
            <Select
              label="Campus venue"
              value={venueId}
              onChange={setVenueId}
              options={venues.map((v) => ({ value: v.id, label: `${v.name} (${v.building})` }))}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="college-event-date" className="block text-xs font-medium text-zinc-500 mb-1.5">
                Date
              </label>
              <input
                id="college-event-date"
                type="date"
                required
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-zinc-200 bg-white text-sm text-zinc-900 focus:outline-none focus:border-zinc-900 transition-colors tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="college-event-start" className="block text-xs font-medium text-zinc-500 mb-1.5">
                Start
              </label>
              <input
                id="college-event-start"
                type="time"
                required
                value={startTimeStr}
                onChange={(e) => setStartTimeStr(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-zinc-200 bg-white text-sm text-zinc-900 focus:outline-none focus:border-zinc-900 transition-colors tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="college-event-end" className="block text-xs font-medium text-zinc-500 mb-1.5">
                End
              </label>
              <input
                id="college-event-end"
                type="time"
                required
                value={endTimeStr}
                onChange={(e) => setEndTimeStr(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-zinc-200 bg-white text-sm text-zinc-900 focus:outline-none focus:border-zinc-900 transition-colors tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Coordinator (optional)"
              value={coordinatorId}
              onChange={setCoordinatorId}
              options={[
                { value: "", label: "Principal / VP Self-Managed" },
                ...staffUsers.map((u) => ({ value: u.id, label: `${u.full_name} (${u.role})` })),
              ]}
            />
            <div>
              <label htmlFor="college-event-budget" className="block text-xs font-medium text-zinc-500 mb-1.5">
                Budget (INR)
              </label>
              <input
                id="college-event-budget"
                type="number"
                min="0"
                step="500"
                value={estimatedBudget}
                onChange={(e) => setEstimatedBudget(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-zinc-200 bg-white text-sm text-zinc-900 focus:outline-none focus:border-zinc-900 transition-colors tabular-nums"
              />
            </div>
          </div>

          <div>
            <label htmlFor="college-event-description" className="block text-xs font-medium text-zinc-500 mb-1.5">
              Description
            </label>
            <textarea
              id="college-event-description"
              rows={3}
              required
              minLength={10}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Agenda, guests, and schedule details…"
              className="w-full px-3 py-2.5 rounded-xl border border-zinc-200 bg-white text-sm text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-zinc-900 transition-colors resize-none leading-relaxed"
            />
          </div>

          {needsLeadOverride && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-2 text-xs">
              <div className="font-semibold text-amber-950">
                Confirm advance notice override
              </div>
              <input
                type="text"
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                placeholder="Reason for urgent scheduling override…"
                className="w-full px-3 py-2 rounded-lg border border-amber-300 bg-white text-sm text-zinc-900 focus:outline-none focus:border-amber-500"
              />
            </div>
          )}

          {pendingCollisions.length > 0 && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 space-y-2 text-xs">
              <div className="font-semibold text-rose-950">
                Colliding bookings to bump ({pendingCollisions.length})
              </div>
              <ul className="list-disc pl-4 space-y-0.5 text-rose-900">
                {pendingCollisions.map((col) => (
                  <li key={col.id}>
                    {col.title} ({col.origin_type}, {col.status})
                  </li>
                ))}
              </ul>
              <input
                type="text"
                value={rescheduleReason}
                onChange={(e) => setRescheduleReason(e.target.value)}
                placeholder="Notice sent to bumped organizers (optional)…"
                className="w-full px-3 py-2 rounded-lg border border-rose-300 bg-white text-sm text-zinc-900 focus:outline-none focus:border-rose-500"
              />
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-zinc-100 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-sm font-medium text-zinc-700 cursor-pointer whitespace-nowrap transition-colors active:scale-[0.98]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="h-9 px-4 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-sm font-semibold text-white cursor-pointer whitespace-nowrap disabled:opacity-50 transition-colors active:scale-[0.98]"
          >
            {submitting
              ? "Publishing…"
              : pendingCollisions.length > 0 || needsLeadOverride
              ? "Override & Publish"
              : "Publish Event"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
