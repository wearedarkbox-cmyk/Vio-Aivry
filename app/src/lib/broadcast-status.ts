/** What each broadcast and recipient state is called, and its tone. */

import type { Tone } from "@/components/ui/tag-chip";
import type { BroadcastStatus, RecipientStatus } from "@/types";

export interface StatusDisplay {
  label: string;
  tone: Tone;
}

export const broadcastStatusConfig: Record<BroadcastStatus, StatusDisplay> = {
  draft: {
    label: "draft",
    tone: "neutral",
  },
  scheduled: {
    label: "scheduled",
    tone: "info",
  },
  sending: {
    label: "sending",
    tone: "wait",
  },
  sent: {
    label: "sent",
    tone: "good",
  },
  failed: {
    label: "failed",
    tone: "bad",
  },
};

export const recipientStatusConfig: Record<RecipientStatus, StatusDisplay> = {
  pending: {
    label: "pending",
    tone: "neutral",
  },
  sent: {
    label: "sent",
    tone: "good",
  },
  delivered: {
    label: "delivered",
    tone: "good",
  },
  read: {
    label: "read",
    tone: "good",
  },
  replied: {
    label: "replied",
    tone: "good",
  },
  failed: {
    label: "failed",
    tone: "bad",
  },
};

/**
 * Tolerant lookup — callers often have a generic string status
 * coming from Supabase. Falls back to the "draft" / "pending"
 * entry so the UI never crashes on an unknown value.
 */
export function getBroadcastStatus(status: string): StatusDisplay {
  return (
    broadcastStatusConfig[status as BroadcastStatus] ??
    broadcastStatusConfig.draft
  );
}

export function getRecipientStatus(status: string): StatusDisplay {
  return (
    recipientStatusConfig[status as RecipientStatus] ??
    recipientStatusConfig.pending
  );
}
