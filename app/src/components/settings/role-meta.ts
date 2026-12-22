import type { AccountRole } from '@/lib/auth/roles';
import type { ChipVariant } from './settings-chip';

/**
 * Single source of truth for per-role chip metadata across settings
 * surfaces (the Overview identity chip and the Members roster/invite
 * chips).
 */
export const ROLE_META: Record<
  AccountRole,
  { label: string; variant: ChipVariant }
> = {
  owner: {
    label: 'owner',
    variant: 'owner',
  },
  admin: {
    label: 'admin',
    variant: 'admin',
  },
  agent: {
    label: 'agent',
    variant: 'muted',
  },
  viewer: {
    label: 'viewer',
    variant: 'muted',
  },
};
