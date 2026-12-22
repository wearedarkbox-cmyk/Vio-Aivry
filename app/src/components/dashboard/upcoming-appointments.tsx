"use client";

import { format, isToday, isTomorrow } from "date-fns";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { buttonVariants } from "@/components/ui/button";
import { EmptyNote, Panel, PanelHeader } from "@/components/ui/panel";
import type { UpcomingAppointment } from "@/lib/dashboard/types";
import { Skeleton } from "./skeleton";

interface UpcomingAppointmentsProps {
  items: UpcomingAppointment[] | null;
  loading: boolean;
}

export function UpcomingAppointments({
  items,
  loading,
}: UpcomingAppointmentsProps) {
  const t = useTranslations("Dashboard.appointments");

  const day = (at: Date) =>
    isToday(at)
      ? t("today")
      : isTomorrow(at)
        ? t("tomorrow")
        : format(at, "EEE d MMM");

  return (
    <Panel className="flex h-full flex-col">
      <PanelHeader
        action={
          <Link
            className="text-sm font-medium text-primary underline-offset-4 hover:underline"
            href="/appointments"
          >
            {t("viewAll")}
          </Link>
        }
        title={t("title")}
      />
      {loading ? (
        <div className="mt-5 space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton className="h-12" key={i} />
          ))}
        </div>
      ) : !items || items.length === 0 ? (
        <EmptyNote
          action={
            <Link
              className={buttonVariants({ variant: "outline" })}
              href="/appointments"
            >
              {t("schedule")}
            </Link>
          }
          hint={t("noneHint")}
          title={t("none")}
        />
      ) : (
        <ul className="mt-3 divide-y divide-border">
          {items.map((item) => {
            const at = new Date(item.scheduled_at);
            return (
              <li className="flex items-center gap-4 py-3" key={item.id}>
                <time className="w-20 shrink-0" dateTime={item.scheduled_at}>
                  <span className="block font-medium tabular-nums">
                    {format(at, "h:mm a")}
                  </span>
                  <span className="block text-sm text-muted-foreground">
                    {day(at)}
                  </span>
                </time>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{item.customer_name}</p>
                  <p className="truncate text-sm text-muted-foreground">
                    {item.service_type || item.customer_phone}
                  </p>
                </div>
                {item.meeting_link ? (
                  <a
                    className={buttonVariants({
                      variant: "outline",
                      size: "sm",
                    })}
                    href={item.meeting_link}
                    rel="noreferrer"
                    target="_blank"
                  >
                    {t("join")}
                  </a>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
