"use client";

import type { Deal, PipelineStage } from "@/types";
import { PersonAvatar } from "@/components/ui/person-avatar";
import { StatusTag } from "@/components/ui/tag-chip";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/lib/currency";
import { useTranslations } from "next-intl";

interface DealCardProps {
  deal: Deal;
  stage: PipelineStage | null;
  onEdit: (deal: Deal) => void;
  isOverlay?: boolean;
}

function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

export function DealCard({ deal, onEdit, isOverlay }: DealCardProps) {
  const t = useTranslations("Pipelines.card");
  const contactLabel =
    deal.contact?.name || deal.contact?.phone || t("noContact");
  const assigneeLabel = deal.assignee?.full_name || null;

  return (
    <button
      type="button"
      onClick={(e) => {
        // `onClick` still fires after a non-drag tap because the PointerSensor
        // requires 5px movement before it counts as a drag.
        if (isOverlay) return;
        e.stopPropagation();
        onEdit(deal);
      }}
      className={cn(
        "group relative w-full cursor-pointer rounded-xl bg-card p-3.5 text-left transition-colors duration-150",
        isOverlay ? "shadow-(--menu-shadow)" : "hover:bg-card-2",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <h4 className="flex-1 text-sm font-medium leading-snug text-foreground break-words">
          {deal.title}
        </h4>
        {deal.status === "won" && <StatusTag tone="good">{t("won")}</StatusTag>}
        {deal.status === "lost" && (
          <StatusTag tone="bad">{t("lost")}</StatusTag>
        )}
      </div>

      <p className="truncate text-sm text-muted-foreground">{contactLabel}</p>

      <p className="mt-3 text-lg leading-6 tabular-nums">
        {formatCurrency(deal.value, deal.currency)}
      </p>

      {(deal.expected_close_date || assigneeLabel) && (
        <div className="mt-2 flex min-h-6 items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            {deal.expected_close_date
              ? t("closes", { date: formatDate(deal.expected_close_date) })
              : null}
          </span>
          {assigneeLabel && (
            <span title={assigneeLabel}>
              <PersonAvatar
                className="size-6 text-[11px]"
                name={assigneeLabel}
              />
            </span>
          )}
        </div>
      )}
    </button>
  );
}
