import { format } from "date-fns";

import { Button } from "@/components/ui/button";
import { EmptyNote, Panel } from "@/components/ui/panel";
import { StatusTag, type Tone } from "@/components/ui/tag-chip";

import type { EmailCampaign } from "./email";

const STATUS: Record<string, { label: string; tone: Tone }> = {
  completed: { label: "Sent", tone: "good" },
  sending: { label: "Sending", tone: "wait" },
  partial: { label: "Partly sent", tone: "wait" },
  failed: { label: "Failed", tone: "bad" },
};

export function CampaignList({
  campaigns,
  onCreate,
}: {
  campaigns: EmailCampaign[] | null;
  onCreate: () => void;
}) {
  if (campaigns === null)
    return (
      <Panel role="status">
        <span className="sr-only">Loading campaigns</span>
        <div className="h-40 animate-pulse rounded-lg bg-muted" />
      </Panel>
    );
  if (campaigns.length === 0)
    return (
      <Panel className="py-2 sm:py-2">
        <EmptyNote
          action={<Button onClick={onCreate}>New email campaign</Button>}
          hint="Write one email, and each person gets it with their own name and company filled in."
          title="No email campaigns yet"
        />
      </Panel>
    );
  return (
    <Panel className="py-2 sm:py-2">
      <ul className="divide-y divide-border">
        {campaigns.map((c) => {
          const status = STATUS[c.status] ?? {
            label: c.status,
            tone: "neutral" as Tone,
          };
          return (
            <li
              className="grid gap-x-6 gap-y-1 py-4 sm:grid-cols-[minmax(0,1fr)_12rem_7rem] sm:items-center"
              key={c.id}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h3 className="min-w-0 font-medium break-words">
                    {c.name || c.subject || "Untitled campaign"}
                  </h3>
                  <StatusTag tone={status.tone}>{status.label}</StatusTag>
                </div>
                {c.name && c.subject && (
                  <p className="text-sm break-words text-muted-foreground">
                    {c.subject}
                  </p>
                )}
              </div>
              <p className="text-sm tabular-nums">
                {c.sentCount || 0} of {c.totalCount || 0} sent
                {(c.failedCount ?? 0) > 0 && (
                  <span className="block text-destructive">
                    {c.failedCount} failed
                  </span>
                )}
              </p>
              <p className="text-sm text-muted-foreground tabular-nums sm:text-right">
                {format(new Date(c.createdAt), "d MMM yyyy")}
              </p>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
