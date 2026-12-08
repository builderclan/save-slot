"use client";

import { AdminVenueModal, type NewVenueData } from "./admin-venue-modal";

export type { NewVenueData };

export interface AdminAddVenueModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: NewVenueData) => Promise<void>;
  isSubmitting?: boolean;
}

export function AdminAddVenueModal(props: AdminAddVenueModalProps) {
  return <AdminVenueModal mode="create" {...props} />;
}
