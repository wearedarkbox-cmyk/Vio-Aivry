"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { canEditSettings } from "@/lib/auth/roles";
import { EmptyNote, Panel, PanelHeader } from "@/components/ui/panel";

import { PickList } from "./fields";
import { Skeleton } from "@/components/dashboard/skeleton";
import { BarChart } from "@/components/tremor/bar-chart";
import { formatCompactNumber } from "@/lib/currency";
import { format, parseISO } from "date-fns";

interface UsageResponse {
  window_days: number;
  truncated: boolean;
  totals: {
    calls: number;
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
  by_mode: {
    auto_reply: { calls: number; tokens: number };
    draft: { calls: number; tokens: number };
  };
  by_model: {
    model: string;
    provider: string;
    calls: number;
    tokens: number;
  }[];
  daily: { date: string; tokens: number; calls: number }[];
}

const WINDOWS = [7, 30, 90] as const;

/**
 * Token-spend dashboard for the account's BYO key. Admin-only (spend is
 * billing-class), mirroring the `ai_usage_log` SELECT policy and the
 * `GET /api/ai/usage` route. Renders nothing for non-admins.
 */
export function AiUsageCard() {
  const { accountId, accountRole, profileLoading } = useAuth();
  const canView = accountRole ? canEditSettings(accountRole) : false;

  const [days, setDays] = useState<number>(30);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<UsageResponse | null>(null);
  const loadedRef = useRef<string | null>(null);

  const fetchUsage = useCallback(async (windowDays: number) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/ai/usage?days=${windowDays}`, {
        cache: "no-store",
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        toast.error(json?.error ?? "Failed to load usage");
        setData(null);
        return;
      }
      setData(json as UsageResponse);
    } catch {
      toast.error("Failed to load usage");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!canView || !accountId) return;
    // Refetch on account switch or window change.
    const key = `${accountId}:${days}`;
    if (loadedRef.current === key) return;
    loadedRef.current = key;
    void fetchUsage(days);
  }, [canView, accountId, days, fetchUsage]);

  if (profileLoading || !canView) return null;

  const chartData =
    data?.daily.map((d) => ({
      day: format(parseISO(d.date), "MMM d"),
      Tokens: d.tokens,
    })) ?? [];
  const hasSpend = (data?.totals.total_tokens ?? 0) > 0;

  return (
    <Panel>
      <PanelHeader
        action={
          <PickList
            id="usage-window"
            label="Period"
            onChange={(v) => setDays(Number(v))}
            options={WINDOWS.map((w) => ({
              value: String(w),
              label: `Last ${w} days`,
            }))}
            value={String(days)}
          />
        }
        description="Tokens used on your provider key by suggested replies and auto-replies. Only counts are kept, never message text."
        title="Token usage"
      />
      <div className="mt-6">
        {loading || !data ? (
          <Skeleton className="h-[220px] w-full" />
        ) : !hasSpend ? (
          <EmptyNote
            hint="This fills in as the agent drafts and sends replies."
            title={`No AI usage in the last ${data.window_days} days`}
          />
        ) : (
          <div className="space-y-8">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
              <Stat
                label="Total tokens"
                value={formatCompactNumber(data.totals.total_tokens)}
              />
              <Stat label="Requests" value={String(data.totals.calls)} />
              <Stat
                label="Auto-reply tokens"
                value={formatCompactNumber(data.by_mode.auto_reply.tokens)}
              />
              <Stat
                label="Draft tokens"
                value={formatCompactNumber(data.by_mode.draft.tokens)}
              />
            </dl>

            <div>
              <h3 className="font-medium">Tokens per day</h3>
              <BarChart
                categories={["Tokens"]}
                className="mt-3 h-[200px]"
                colors={["blue"]}
                data={chartData}
                index="day"
                showLegend={false}
                valueFormatter={(v) => formatCompactNumber(v)}
                yAxisWidth={48}
              />
            </div>

            {data.by_model.length > 0 && (
              <div>
                <h3 className="font-medium">By model</h3>
                <table className="mt-2 w-full text-sm">
                  <thead className="text-left text-muted-foreground">
                    <tr>
                      <th className="py-2 font-normal">Model</th>
                      <th className="py-2 font-normal max-sm:hidden">
                        Provider
                      </th>
                      <th className="py-2 text-right font-normal">Requests</th>
                      <th className="py-2 text-right font-normal">Tokens</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border tabular-nums">
                    {data.by_model.map((m) => (
                      <tr key={`${m.provider}:${m.model}`}>
                        <td className="py-2.5 pr-4 break-all">{m.model}</td>
                        <td className="py-2.5 pr-4 text-muted-foreground max-sm:hidden">
                          {m.provider}
                        </td>
                        <td className="py-2.5 text-right">{m.calls}</td>
                        <td className="py-2.5 pl-4 text-right">
                          {formatCompactNumber(m.tokens)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {data.truncated && (
              <p className="text-sm text-muted-foreground">
                There is too much usage to add up in full, so this shows only
                the most recent records.
              </p>
            )}
          </div>
        )}
      </div>
    </Panel>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-3xl font-light tabular-nums">{value}</dd>
    </div>
  );
}
