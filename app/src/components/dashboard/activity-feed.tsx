"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  type AppIcon,
  Briefcase,
  CalendarCheck,
  MessageSquare,
  Radio,
  UserPlus,
  Zap,
} from "@/components/icons";
import { EmptyNote, Panel, PanelHeader } from "@/components/ui/panel";
import type { ActivityItem, ActivityKind } from "@/lib/dashboard/types";
import { cn } from "@/lib/utils";
import { Skeleton } from "./skeleton";

interface ActivityFeedProps {
  items: ActivityItem[] | null;
  loading: boolean;
}

const PAGE_SIZES = [5, 10, 20, 50] as const;
type PageSize = (typeof PAGE_SIZES)[number];

const KIND_ICON: Record<ActivityKind, AppIcon> = {
  message: MessageSquare,
  contact: UserPlus,
  deal: Briefcase,
  broadcast: Radio,
  automation: Zap,
  appointment: CalendarCheck,
};

export function ActivityFeed({ items, loading }: ActivityFeedProps) {
  const t = useTranslations("Dashboard.activityFeed");
  const [pageSize, setPageSize] = useState<PageSize>(5);
  const totalLoaded = items?.length ?? 0;
  const visible = items?.slice(0, pageSize) ?? [];

  return (
    <Panel>
      <PanelHeader
        action={
          <Link
            className="text-sm font-medium text-primary underline-offset-4 hover:underline"
            href="/inbox"
          >
            {t("viewAll")}
          </Link>
        }
        title={t("title")}
      />
      {loading ? (
        <div className="mt-5 space-y-3">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton className="h-9" key={i} />
          ))}
        </div>
      ) : totalLoaded === 0 ? (
        <EmptyNote hint={t("noActivityHint")} title={t("noActivity")} />
      ) : (
        <>
          <ul className="mt-3 divide-y divide-border">
            {visible.map((it) => {
              const Icon = KIND_ICON[it.kind];
              const row = (
                <>
                  <Icon
                    aria-hidden="true"
                    className="size-5 shrink-0 text-primary"
                  />
                  <span className="min-w-0 flex-1 truncate">{it.text}</span>
                  <time
                    className="shrink-0 text-sm text-muted-foreground tabular-nums"
                    dateTime={it.at}
                  >
                    {relativeTime(it.at, t)}
                  </time>
                </>
              );
              const cls = "flex min-h-12 items-center gap-3.5 py-2.5";
              return (
                <li key={it.id}>
                  {it.href ? (
                    <Link
                      className={cn(
                        cls,
                        "rounded-md underline-offset-4 hover:underline",
                      )}
                      href={it.href}
                    >
                      {row}
                    </Link>
                  ) : (
                    <div className={cls}>{row}</div>
                  )}
                </li>
              );
            })}
          </ul>
          <footer className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
            <span className="tabular-nums">
              {t("showingOf", {
                visible: visible.length,
                totalLoaded,
                plus: totalLoaded === 50 ? "+" : "",
              })}
            </span>
            <div
              aria-label={t("show")}
              className="flex items-center gap-1"
              role="group"
            >
              <span className="mr-1">{t("show")}</span>
              {PAGE_SIZES.map((size, i) => (
                <button
                  aria-pressed={pageSize === size}
                  className="touch-target relative h-8 min-w-8 rounded-md px-2 tabular-nums transition-colors duration-150 hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-40 aria-pressed:bg-secondary aria-pressed:font-medium aria-pressed:text-foreground"
                  disabled={i > 0 && totalLoaded <= PAGE_SIZES[i - 1]}
                  key={size}
                  onClick={() => setPageSize(size)}
                  type="button"
                >
                  {size}
                </button>
              ))}
            </div>
          </footer>
        </>
      )}
    </Panel>
  );
}

function relativeTime(
  iso: string,
  t: ReturnType<typeof useTranslations>,
): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const diffSec = Math.round((Date.now() - then) / 1000);
  if (diffSec < 60) return t("timeS", { sec: Math.max(1, diffSec) });
  if (diffSec < 3600) return t("timeM", { min: Math.floor(diffSec / 60) });
  if (diffSec < 86400) return t("timeH", { hr: Math.floor(diffSec / 3600) });
  if (diffSec < 2_592_000)
    return t("timeD", { day: Math.floor(diffSec / 86400) });
  return new Date(iso).toLocaleDateString();
}
