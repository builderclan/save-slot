"use client";

import type { Venue } from "@/types/database";
import { AdminVenueModal, type EditVenueData } from "./admin-venue-modal";

export type { EditVenueData };

export interface AdminEditVenueModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (venueId: string, data: EditVenueData) => Promise<void>;
  venue: Venue | null;
  isSubmitting?: boolean;
}

export function AdminEditVenueModal(props: AdminEditVenueModalProps) {
  return <AdminVenueModal mode="edit" {...props} />;
}
