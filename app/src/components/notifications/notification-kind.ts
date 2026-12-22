import {
  AlertCircle,
  type AppIcon,
  At,
  CalendarCheck,
  HandHeart,
  Radio,
  UserPlus,
} from "@/components/icons";
import type { NotificationType } from "@/types";

export const NOTIFICATION_ICON: Record<NotificationType, AppIcon> = {
  conversation_assigned: UserPlus,
  urgent_message: AlertCircle,
  human_handoff: HandHeart,
  flow_handoff: HandHeart,
  appointment_booked: CalendarCheck,
  broadcast_completed: Radio,
  mention: At,
};

/** Only the kinds that need someone now get a status colour. */
export const NOTIFICATION_TONE: Record<NotificationType, string> = {
  conversation_assigned: "text-primary",
  urgent_message: "text-destructive",
  human_handoff: "text-waiting",
  flow_handoff: "text-waiting",
  appointment_booked: "text-primary",
  broadcast_completed: "text-primary",
  mention: "text-primary",
};

export const URGENT_TYPES: NotificationType[] = [
  "urgent_message",
  "human_handoff",
  "flow_handoff",
];
