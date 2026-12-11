"use client";

import { useState, useEffect } from "react";
import { Modal } from "@/components/ui/modal";
import type { Venue } from "@/types/database";

export interface NewVenueData {
  name: string;
  building: string;
  capacity: string;
  address: string;
  notes: string;
}

export interface EditVenueData {
  name: string;
  building: string;
  capacity: number;
  address: string;
  notes: string;
  is_active: boolean;
}

export type AdminVenueModalProps =
  | {
      mode: "create";
      isOpen: boolean;
      onClose: () => void;
      onSubmit: (data: NewVenueData) => Promise<void>;
      isSubmitting?: boolean;
    }
  | {
      mode: "edit";
      isOpen: boolean;
      onClose: () => void;
      onSubmit: (venueId: string, data: EditVenueData) => Promise<void>;
      venue: Venue | null;
      isSubmitting?: boolean;
    };

export function AdminVenueModal(props: AdminVenueModalProps) {
  const { mode, isOpen, onClose, isSubmitting = false } = props;
  const venue = mode === "edit" ? props.venue : null;

  const [name, setName] = useState(venue?.name || "");
  const [building, setBuilding] = useState(venue?.building || "");
  const [capacity, setCapacity] = useState(String(venue?.capacity || 100));
  const [address, setAddress] = useState(venue?.address || "");
  const [notes, setNotes] = useState(venue?.notes || "");
  const [isActive, setIsActive] = useState(venue ? venue.is_active : true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (mode === "edit" && venue) {
      setName(venue.name);
      setBuilding(venue.building || "");
      setCapacity(String(venue.capacity || 100));
      setAddress(venue.address || "");
      setNotes(venue.notes || "");
      setIsActive(venue.is_active);
      setError(null);
    } else if (mode === "create") {
      setName("");
      setBuilding("");
      setCapacity("100");
      setAddress("");
      setNotes("");
      setIsActive(true);
      setError(null);
    }
  }, [mode, venue, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedCapacity = parseInt(capacity, 10);
    if (!Number.isFinite(parsedCapacity) || parsedCapacity < 1) {
      setError("Capacity must be at least 1.");
      return;
    }

    try {
      if (props.mode === "edit") {
        if (!props.venue) return;
        await props.onSubmit(props.venue.id, {
          name: name.trim(),
          building: building.trim(),
          capacity: parsedCapacity,
          address: address.trim(),
          notes: notes.trim(),
          is_active: isActive,
        });
      } else {
        await props.onSubmit({
          name: name.trim(),
          building: building.trim(),
          capacity: String(parsedCapacity),
          address: address.trim(),
          notes: notes.trim(),
        });
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : mode === "edit"
            ? "Error updating facility"
            : "Error creating facility",
      );
    }
  };

  const prefix = mode === "edit" ? "edit" : "add";
  const inputClass =
    "w-full px-3.5 py-2.5 rounded-xl border border-zinc-200/90 bg-white text-xs sm:text-sm font-medium text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-none focus:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20 shadow-2xs transition-colors";

  return (
    <Modal
      isOpen={mode === "edit" ? isOpen && !!venue : isOpen}
      onClose={onClose}
      title={mode === "edit" ? "Edit Campus Facility" : "Add Campus Facility / Venue"}
      description={
        mode === "edit"
          ? venue
            ? `Update specifications and availability for "${venue.name}".`
            : ""
          : "Add a bookable space for deterministic conflict checking and community scheduling."
      }
    >
      {error && (
        <div
          role="alert"
          aria-live="polite"
          className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-xs"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor={`${prefix}-venue-name`} className="block text-xs font-semibold text-zinc-900 mb-1">
            Venue Name *
          </label>
          <input
            id={`${prefix}-venue-name`}
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={mode === "create" ? "e.g. Media Lab 304" : undefined}
            className={inputClass}
          />
        </div>

        <div className="grid grid-cols-2 gap-3.5">
          <div>
            <label htmlFor={`${prefix}-venue-building`} className="block text-xs font-semibold text-zinc-900 mb-1">
              Building
            </label>
            <input
              id={`${prefix}-venue-building`}
              type="text"
              value={building}
              onChange={(e) => setBuilding(e.target.value)}
              placeholder={mode === "create" ? "e.g. Arts Wing" : undefined}
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor={`${prefix}-venue-capacity`} className="block text-xs font-semibold text-zinc-900 mb-1">
              Capacity
            </label>
            <input
              id={`${prefix}-venue-capacity`}
              type="number"
              min={1}
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
              placeholder={mode === "create" ? "80" : undefined}
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label htmlFor={`${prefix}-venue-address`} className="block text-xs font-semibold text-zinc-900 mb-1">
            Address / Level
          </label>
          <input
            id={`${prefix}-venue-address`}
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor={`${prefix}-venue-notes`} className="block text-xs font-semibold text-zinc-900 mb-1">
            Notes / Equipment
          </label>
          <textarea
            id={`${prefix}-venue-notes`}
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200/90 bg-white text-xs leading-relaxed text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-none focus:border-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500/20 shadow-2xs transition-colors resize-none"
          />
        </div>

        {mode === "edit" && (
          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="editVenueIsActive"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
            />
            <label htmlFor="editVenueIsActive" className="text-xs font-medium text-zinc-700 cursor-pointer">
              Facility is active and available for event scheduling
            </label>
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-zinc-100">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-4 py-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors cursor-pointer shadow-2xs disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="px-4.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs shadow-2xs transition-colors cursor-pointer disabled:opacity-50 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
          >
            {isSubmitting
              ? mode === "edit"
                ? "Saving…"
                : "Creating…"
              : mode === "edit"
                ? "Save Changes"
                : "Create Facility"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
