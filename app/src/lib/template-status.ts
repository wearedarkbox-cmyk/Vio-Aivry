/**
 * Shared display config for message_templates.status.
 *
 * The DB stores Meta's raw enum (DRAFT / APPROVED / PENDING / REJECTED /
 * PAUSED / DISABLED / IN_APPEAL / PENDING_DELETION) — the UI maps it to
 * a readable label and a tone here so the template manager,
 * inbox picker, and broadcast picker stay aligned.
 */

import type { Tone } from '@/components/ui/tag-chip';
import type { MessageTemplateStatus } from '@/types';

export interface TemplateStatusDisplay {
  label: string;
  tone: Tone;
}

export const templateStatusConfig: Record<
  MessageTemplateStatus,
  TemplateStatusDisplay
> = {
  DRAFT: {
    label: 'Draft',
    tone: 'neutral',
  },
  PENDING: {
    label: 'Pending',
    tone: 'wait',
  },
  APPROVED: {
    label: 'Approved',
    tone: 'good',
  },
  REJECTED: {
    label: 'Rejected',
    tone: 'bad',
  },
  PAUSED: {
    label: 'Paused',
    tone: 'wait',
  },
  DISABLED: {
    label: 'Disabled',
    tone: 'bad',
  },
  IN_APPEAL: {
    label: 'In Appeal',
    tone: 'info',
  },
  PENDING_DELETION: {
    label: 'Pending Deletion',
    tone: 'neutral',
  },
};
