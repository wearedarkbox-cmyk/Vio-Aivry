"use client";

import { useTranslations } from "next-intl";
import { EmptyNote, Panel, PanelHeader } from "@/components/ui/panel";
import { DOW_SHORT_MON_FIRST } from "@/lib/dashboard/date-utils";
import type { ResponseTimeSummary } from "@/lib/dashboard/types";
import { cn } from "@/lib/utils";
import { Skeleton } from "./skeleton";

interface ResponseTimeChartProps {
  data: ResponseTimeSummary | null;
  loading: boolean;
  /** Minutes. Drawn as a line across the bars. */
  thresholdMinutes?: number;
}

/** Average first reply per weekday against the target. */
export function ResponseTimeChart({
  data,
  loading,
  thresholdMinutes = 5,
}: ResponseTimeChartProps) {
  const t = useTranslations("Dashboard.responseTimeChart");
  const hasData = data?.buckets.some((b) => b.avgMinutes != null) ?? false;
  const max =
    Math.max(
      thresholdMinutes * 1.6,
      ...(data?.buckets.map((b) => b.avgMinutes ?? 0) ?? []),
    ) * 1.12;
  const week = data?.thisWeekAvg ?? null;

  return (
    <Panel className="flex h-full flex-col">
      <PanelHeader description={t("description")} title={t("title")} />
      {loading ? (
        <Skeleton className="mt-6 h-52" />
      ) : !data || !hasData ? (
        <EmptyNote hint={t("noRepliesHint")} title={t("noReplies")} />
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-end gap-x-10 gap-y-3">
            <dl className="flex items-end gap-x-10">
              <div>
                <dt className="text-sm text-muted-foreground">
                  {t("thisWeek")}
                </dt>
                <dd className="text-4xl font-light tracking-[-0.03em] tabular-nums">
                  {fmt(week)}
                </dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">
                  {t("lastWeek")}
                </dt>
                <dd className="text-xl leading-10 tabular-nums">
                  {fmt(data.lastWeekAvg)}
                </dd>
              </div>
            </dl>
            {week != null ? (
              <p
                className={cn(
                  "pb-2 text-sm font-medium",
                  week <= thresholdMinutes
                    ? "text-(--good-text)"
                    : "text-waiting",
                )}
              >
                {week <= thresholdMinutes ? t("onTrack") : t("attention")}
              </p>
            ) : null}
          </div>

          <div className="relative mt-6 min-h-44 flex-1">
            <div
              aria-hidden="true"
              className="absolute inset-x-0 border-t border-dashed border-input"
              style={{
                bottom: `calc(1.75rem + (100% - 1.75rem) * ${thresholdMinutes / max})`,
              }}
            >
              <span className="absolute right-0 bottom-0.5 text-xs text-muted-foreground tabular-nums">
                {t("targetLine", { minutes: thresholdMinutes })}
              </span>
            </div>
            <ul className="absolute inset-0 grid grid-cols-7 gap-2 sm:gap-4">
              {data.buckets.map((b, i) => (
                <li
                  className="group relative flex min-w-0 flex-col items-center justify-end rounded-md outline-offset-2"
                  key={b.dow}
                  // Each bar can be reached by keyboard to read its value.

                  tabIndex={0}
                >
                  <div className="flex w-full min-h-0 flex-1 items-end justify-center">
                    {b.avgMinutes != null ? (
                      <div
                        className="relative w-full max-w-9 rounded-t-[4px] bg-chart-1"
                        style={{
                          height: `${Math.max(1.5, (b.avgMinutes / max) * 100)}%`,
                        }}
                      >
                        <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 -translate-x-1/2 rounded-md bg-foreground px-2 py-1 text-xs whitespace-nowrap text-background tabular-nums opacity-0 transition-opacity duration-100 group-hover:opacity-100 group-focus-visible:opacity-100">
                          {fmt(b.avgMinutes)}
                        </span>
                      </div>
                    ) : null}
                  </div>
                  <span className="flex h-7 items-end text-xs text-muted-foreground">
                    {DOW_SHORT_MON_FIRST[i]}
                    <span className="sr-only">: {fmt(b.avgMinutes)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </Panel>
  );
}

function fmt(mins: number | null): string {
  if (mins == null) return "No replies yet";
  if (mins < 1) return `${Math.max(1, Math.round(mins * 60))} sec`;
  if (mins < 60) return `${mins.toFixed(1)} min`;
  return `${(mins / 60).toFixed(1)} hr`;
}
