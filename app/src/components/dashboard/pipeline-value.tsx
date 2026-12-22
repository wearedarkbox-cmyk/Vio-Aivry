"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { EmptyNote, Panel, PanelHeader } from "@/components/ui/panel";
import { formatCurrencyShort } from "@/lib/currency";
import type { PipelineDonutData } from "@/lib/dashboard/types";
import { Skeleton } from "./skeleton";

interface PipelineValueProps {
  data: PipelineDonutData | null;
  loading: boolean;
  /** Account default currency for the totals. */
  currency: string;
}

/** Open deal value per stage. Bars share one scale, so lengths compare. */
export function PipelineValue({ data, loading, currency }: PipelineValueProps) {
  const t = useTranslations("Dashboard.pipelineDonut");
  const max = Math.max(1, ...(data?.stages.map((s) => s.totalValue) ?? []));

  return (
    <Panel className="flex h-full flex-col">
      <PanelHeader description={t("description")} title={t("title")} />
      {loading ? (
        <Skeleton className="mt-6 h-52" />
      ) : !data || data.stages.length === 0 ? (
        <EmptyNote hint={t("noOpenDealsHint")} title={t("noOpenDeals")} />
      ) : (
        <>
          <p className="mt-4 text-4xl font-light tracking-[-0.03em] tabular-nums">
            {formatCurrencyShort(data.totalValue, currency)}
          </p>
          <ul className="mt-5 flex flex-col gap-4">
            {data.stages.map((s) => (
              <li key={s.id}>
                <Link
                  className="block rounded-md"
                  href="/pipelines"
                  title={`${s.name}: ${formatCurrencyShort(s.totalValue, currency)}`}
                >
                  <span className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="truncate">{s.name}</span>
                    <span className="shrink-0 tabular-nums">
                      <span className="mr-3 text-muted-foreground">
                        {t("dealCount", { count: s.dealCount })}
                      </span>
                      <span className="font-medium">
                        {formatCurrencyShort(s.totalValue, currency)}
                      </span>
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className="mt-1.5 block h-2 rounded-r-[4px]"
                    style={{
                      background: s.color,
                      width: `${Math.max(1, (s.totalValue / max) * 100)}%`,
                    }}
                  />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}
