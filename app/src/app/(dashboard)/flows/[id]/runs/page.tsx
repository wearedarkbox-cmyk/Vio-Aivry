"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, ChevronRight } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { EmptyNote, PageHeader, Panel } from "@/components/ui/panel";
import { StatusTag, type Tone } from "@/components/ui/tag-chip";
import { toast } from "sonner";
import { format, formatDistanceToNow } from "date-fns";

import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

/**
 * Run history viewer.
 *
 * Lists the 50 most recent runs for a flow, newest first. Each row
 * collapses to a one-liner (contact + status + time); expanding shows
 * the full `flow_run_events` timeline for that run — useful for
 * debugging "why didn't my flow advance?" by surfacing the engine's
 * own log.
 */

interface RunRow {
  id: string;
  status:
    | "active"
    | "completed"
    | "handed_off"
    | "timed_out"
    | "paused_by_agent"
    | "failed";
  current_node_key: string | null;
  started_at: string;
  last_advanced_at: string;
  ended_at: string | null;
  end_reason: string | null;
  vars: Record<string, unknown>;
  reprompt_count: number;
  contact: { id: string; name: string | null; phone: string } | null;
}

interface EventRow {
  flow_run_id: string;
  event_type: string;
  node_key: string | null;
  payload: Record<string, unknown>;
  created_at: string;
}

const STATUS_TONE: Record<RunRow["status"], Tone> = {
  active: "good",
  completed: "neutral",
  handed_off: "wait",
  timed_out: "neutral",
  paused_by_agent: "neutral",
  failed: "bad",
};

export default function FlowRunsPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const t = useTranslations("Flows.logs");
  const tEdit = useTranslations("Flows.edit");

  const [flow, setFlow] = useState<{ id: string; name: string } | null>(null);
  const [runs, setRuns] = useState<RunRow[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!params.id) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/flows/${params.id}/runs`);
        if (res.status === 404) {
          if (!cancelled) setNotFound(true);
          return;
        }
        if (!res.ok) throw new Error(`Failed: ${res.status}`);
        const json = (await res.json()) as {
          flow: { id: string; name: string };
          runs: RunRow[];
          events: EventRow[];
        };
        if (!cancelled) {
          setFlow(json.flow);
          setRuns(json.runs ?? []);
          setEvents(json.events ?? []);
        }
      } catch (err) {
        if (!cancelled) {
          console.error(err);
          toast.error(t("loadError"));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [params.id]);

  function toggle(runId: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(runId)) next.delete(runId);
      else next.add(runId);
      return next;
    });
  }

  if (loading) {
    return (
      <div className="space-y-6" aria-busy="true">
        <div className="h-10 w-72 animate-pulse rounded-lg bg-muted" />
        <div className="h-72 animate-pulse rounded-2xl bg-card" />
      </div>
    );
  }
  if (notFound || !flow) {
    return (
      <Panel>
        <EmptyNote
          title={tEdit("notFound")}
          action={
            <Button variant="outline" onClick={() => router.push("/flows")}>
              {tEdit("backToFlows")}
            </Button>
          }
        />
      </Panel>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3">
        <Button
          variant="ghost"
          size="icon"
          className="-ml-2 mt-0.5"
          aria-label={flow.name}
          onClick={() => router.push(`/flows/${flow.id}`)}
        >
          <ArrowLeft className="size-5" />
        </Button>
        <PageHeader
          title={`${flow.name}: ${t("title").toLowerCase()}`}
          description={t("description")}
        />
      </div>

      {runs.length === 0 ? (
        <Panel>
          <EmptyNote title={t("emptyState")} />
        </Panel>
      ) : (
        <div className="divide-y divide-border overflow-hidden rounded-2xl bg-card">
          {runs.map((run) => (
            <RunCard
              key={run.id}
              run={run}
              events={events.filter((e) => e.flow_run_id === run.id)}
              expanded={expanded.has(run.id)}
              onToggle={() => toggle(run.id)}
              t={t}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function RunCard({
  run,
  events,
  expanded,
  onToggle,
  t,
}: {
  run: RunRow;
  events: EventRow[];
  expanded: boolean;
  onToggle: () => void;
  t: ReturnType<typeof useTranslations>;
}) {
  const contactLabel =
    run.contact?.name?.trim() || run.contact?.phone || t("unknownContact");
  const duration = run.ended_at
    ? formatDistanceToNow(new Date(run.ended_at), {
        addSuffix: false,
      })
    : null;
  return (
    <div>
      <button
        type="button"
        aria-expanded={expanded}
        onClick={onToggle}
        className="flex w-full items-center gap-3 px-5 py-3.5 text-left transition-colors duration-150 hover:bg-card-2 sm:px-6"
      >
        <ChevronRight
          className={cn(
            "size-4.5 shrink-0 text-muted-foreground transition-transform duration-150",
            expanded && "rotate-90",
          )}
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate font-medium">
              {contactLabel}
            </span>
            <StatusTag tone={STATUS_TONE[run.status]}>
              {t(
                run.status === "active"
                  ? "statusActive"
                  : run.status === "completed"
                  ? "statusCompleted"
                  : run.status === "handed_off"
                  ? "statusHandedOff"
                  : run.status === "timed_out"
                  ? "statusTimedOut"
                  : run.status === "paused_by_agent"
                  ? "statusPaused"
                  : "statusFailed"
              )}
            </StatusTag>
            {run.status === "active" && run.current_node_key && (
              <span className="text-sm text-muted-foreground">
                {t("atNode", { node: run.current_node_key })}
              </span>
            )}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-4 text-sm text-muted-foreground">
            <span>{t("started", { time: format(new Date(run.started_at), "PP p") })}</span>
            {run.reprompt_count > 0 && (
              <span>{t("reprompts", { count: run.reprompt_count })}</span>
            )}
            {duration && <span>{t("ranFor", { duration })}</span>}
          </div>
        </div>
      </button>
      {expanded && (
        <div className="bg-card-2 py-4 pr-5 pl-12.5 sm:pl-13.5">
          {Object.keys(run.vars).length > 0 && (
            <details className="mb-3">
              <summary className="cursor-pointer text-sm text-muted-foreground">
                {t("capturedVars", { count: Object.keys(run.vars).length })}
              </summary>
              <pre className="mt-2 overflow-x-auto rounded-lg bg-muted p-3 font-sans text-sm">
                {JSON.stringify(run.vars, null, 2)}
              </pre>
            </details>
          )}
          <div className="flex flex-col gap-1">
            {events.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                {t("noEvents")}
              </p>
            ) : (
              events.map((ev, ix) => <EventLine key={ix} ev={ev} />)
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const EVENT_COLOR: Record<string, string> = {
  started: "text-primary",
  message_sent: "text-foreground",
  reply_received: "text-primary",
  fallback_fired: "text-waiting",
  handoff: "text-waiting",
  error: "text-destructive",
  completed: "text-primary",
};

function EventLine({ ev }: { ev: EventRow }) {
  const cls = EVENT_COLOR[ev.event_type] ?? "text-muted-foreground";
  return (
    <div className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 py-1 text-sm">
      <span className="w-16 shrink-0 text-muted-foreground tabular-nums">
        {format(new Date(ev.created_at), "HH:mm:ss")}
      </span>
      <span className={cn("w-32 shrink-0 capitalize", cls)}>
        {ev.event_type.replaceAll("_", " ")}
      </span>
      {ev.node_key && (
        <span className="shrink-0 text-muted-foreground">{ev.node_key}</span>
      )}
      {Object.keys(ev.payload).length > 0 && (
        <span className="min-w-0 truncate text-muted-foreground">
          {summarizePayload(ev.payload)}
        </span>
      )}
    </div>
  );
}

function summarizePayload(payload: Record<string, unknown>): string {
  // Show the keys that matter most to a human debugger; full JSON is
  // available via the "Captured vars" details panel for the run.
  const keys = ["reply_id", "captured_key", "reason", "advancing_to"];
  for (const k of keys) {
    if (k in payload && payload[k] !== null && payload[k] !== undefined) {
      return `${k}=${String(payload[k]).slice(0, 80)}`;
    }
  }
  return "";
}
