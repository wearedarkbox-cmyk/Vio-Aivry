"use client";

import { formatDistanceToNowStrict } from "date-fns";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { WaitingData } from "@/lib/dashboard/types";

interface WaitingListProps {
  data: WaitingData | null;
  loading: boolean;
}

/** The band the dashboard opens with: customers nobody has answered yet. */
export function WaitingList({ data, loading }: WaitingListProps) {
  const t = useTranslations("Dashboard.waiting");
  const total = data?.total ?? 0;

  return (
    <section
      aria-busy={loading}
      className="flex min-h-80 min-w-0 flex-col rounded-2xl bg-sidebar p-5 text-sidebar-foreground sm:p-7"
    >
      <header className="flex items-start justify-between gap-4">
        <h2 className="text-lg leading-6 font-medium">{t("title")}</h2>
        <Link
          className="text-sm text-sidebar-muted underline-offset-4 transition-colors duration-150 hover:text-sidebar-foreground hover:underline focus-visible:outline-sidebar-ring"
          href="/inbox"
        >
          {t("openInbox")}
        </Link>
      </header>

      {loading ? (
        <div aria-hidden="true" className="mt-6 animate-pulse space-y-5">
          <div className="h-14 w-24 rounded-lg bg-sidebar-accent" />
          {[0, 1, 2].map((i) => (
            <div className="h-9 rounded-lg bg-sidebar-accent" key={i} />
          ))}
        </div>
      ) : (
        <>
          <p className="mt-3 text-7xl leading-none font-light tracking-[-0.04em] tabular-nums">
            {total.toLocaleString()}
          </p>
          {total === 0 || !data ? (
            <div className="mt-auto pt-8">
              <p className="font-medium">{t("none")}</p>
              <p className="mt-1 max-w-[40ch] text-sm text-sidebar-muted">
                {t("noneHint")}
              </p>
            </div>
          ) : (
            <ul className="-mx-3 mt-5 flex flex-col">
              {data.items.map((item) => (
                <li key={item.id}>
                  <Link
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 rounded-lg px-3 py-2.5 transition-colors duration-150 hover:bg-sidebar-accent focus-visible:outline-sidebar-ring sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,1fr)_auto] xl:grid-cols-[minmax(0,11rem)_minmax(0,1fr)_auto]"
                    href={`/inbox?c=${item.id}`}
                  >
                    <span className="truncate font-medium">
                      {item.name || t("unknown")}
                    </span>
                    <span className="order-last col-span-2 truncate text-sm text-sidebar-muted sm:order-none sm:col-span-1 lg:order-last lg:col-span-2 xl:order-none xl:col-span-1">
                      {item.lastMessage || t("noText")}
                    </span>
                    <span className="text-right text-sm text-sidebar-muted tabular-nums">
                      {item.lastMessageAt
                        ? formatDistanceToNowStrict(
                            new Date(item.lastMessageAt),
                          )
                        : null}
                    </span>
                  </Link>
                </li>
              ))}
              {total > data.items.length ? (
                <li className="px-3 pt-2 text-sm text-sidebar-muted">
                  {t("more", { count: total - data.items.length })}
                </li>
              ) : null}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
