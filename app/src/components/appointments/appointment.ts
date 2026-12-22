import type { Tone } from "@/components/ui/tag-chip";

export type AppointmentStatus =
  | "scheduled"
  | "confirmed"
  | "completed"
  | "cancelled"
  | "rescheduled"
  | "no_show";

export interface Appointment {
  id: string;
  conversation_id?: string | null;
  customer_name: string;
  customer_phone?: string | null;
  customer_email?: string | null;
  scheduled_at: string;
  duration_minutes: number;
  service_type?: string | null;
  notes?: string | null;
  status: AppointmentStatus;
}

export const APPOINTMENT_STATUS: Record<
  AppointmentStatus,
  { label: string; tone: Tone }
> = {
  scheduled: { label: "Scheduled", tone: "wait" },
  confirmed: { label: "Confirmed", tone: "good" },
  completed: { label: "Completed", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "bad" },
  rescheduled: { label: "Rescheduled", tone: "info" },
  no_show: { label: "No show", tone: "bad" },
};
