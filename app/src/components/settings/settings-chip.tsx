import type { ReactNode } from "react";

import { StatusTag, type Tone } from "@/components/ui/tag-chip";

/** Small status or role label used across the settings panels. */
export type ChipVariant = "owner" | "admin" | "ok" | "warn" | "muted";

const TONES: Record<ChipVariant, Tone> = {
  owner: "info",
  admin: "info",
  ok: "good",
  warn: "wait",
  muted: "neutral",
};

export function SettingsChip({
  variant = "muted",
  children,
}: {
  variant?: ChipVariant;
  children: ReactNode;
}) {
  return <StatusTag tone={TONES[variant]}>{children}</StatusTag>;
}
