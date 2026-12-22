"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { formatCurrency } from "@/lib/currency";
import type { MetricsBundle } from "@/lib/dashboard/types";
import { Skeleton } from "./skeleton";

interface TodayFiguresProps {
  metrics: MetricsBundle | null;
  loading: boolean;
  currency: string;
}

/** The four headline numbers, set as type rather than as four boxes. */
export function TodayFigures({
  metrics,
  loading,
  currency,
}: TodayFiguresProps) {
  const t = useTranslations("Dashboard.page");

  const change = (delta: number, suffix: string) =>
    delta === 0
      ? t("noChange")
      : `${delta > 0 ? "+" : "−"}${Math.abs(delta).toLocaleString()} ${suffix}`;

  const figures = metrics
    ? [
        {
          label: t("activeConversations"),
          value: metrics.activeConversations.current.toLocaleString(),
          note: change(
            metrics.activeConversations.previous,
            t("newTodayVsYesterday"),
          ),
          href: "/inbox",
        },
        {
          label: t("newContactsToday"),
          value: metrics.newContactsToday.current.toLocaleString(),
          note: change(
            metrics.newContactsToday.current -
              metrics.newContactsToday.previous,
            t("vsYesterday"),
          ),
          href: "/contacts",
        },
        {
          label: t("messagesSentToday"),
          value: metrics.messagesSentToday.current.toLocaleString(),
          note: change(
            metrics.messagesSentToday.current -
              metrics.messagesSentToday.previous,
            t("vsYesterday"),
          ),
          href: "/inbox",
        },
        {
          label: t("openDealsValue"),
          value: formatCurrency(metrics.openDealsValue, currency),
          note: t("openDeals", { count: metrics.openDealsCount }),
          href: "/pipelines",
        },
      ]
    : null;

  return (
    <section
      aria-busy={loading}
      aria-label={t("today")}
      className="flex min-w-0 flex-col justify-center rounded-2xl bg-card px-5 py-2 sm:px-7"
    >
      {figures ? (
        <ul className="divide-y divide-border">
          {figures.map((f) => (
            <li key={f.label}>
              <Link
                className="group flex items-center justify-between gap-4 rounded-lg py-4"
                href={f.href}
              >
                <span className="min-w-0">
                  <span className="block underline-offset-4 group-hover:underline">
                    {f.label}
                  </span>
                  <span className="block text-sm text-muted-foreground tabular-nums">
                    {f.note}
                  </span>
                </span>
                <span className="shrink-0 text-3xl font-light tracking-[-0.03em] tabular-nums sm:text-4xl lg:text-3xl xl:text-4xl">
                  {f.value}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : loading ? (
        <div className="space-y-6 py-5">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton className="h-11" key={i} />
          ))}
        </div>
      ) : (
        <p className="py-6 text-sm text-muted-foreground">
          {t("updatedError")}
        </p>
      )}
    </section>
  );
}
