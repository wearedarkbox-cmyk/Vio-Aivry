import { format } from "date-fns";

import { EmptyNote, Panel } from "@/components/ui/panel";
import { StatusTag } from "@/components/ui/tag-chip";

import type { EmailThread } from "./email";

export const SENTIMENT_TONE = (sentiment?: string) =>
  /urgent|frustrat|unhappy|angry|negative/i.test(sentiment ?? "")
    ? ("bad" as const)
    : /positive|happy/i.test(sentiment ?? "")
      ? ("good" as const)
      : ("neutral" as const);

export function SummaryList({ threads }: { threads: EmailThread[] | null }) {
  if (threads === null)
    return (
      <Panel role="status">
        <span className="sr-only">Loading summaries</span>
        <div className="h-40 animate-pulse rounded-lg bg-muted" />
      </Panel>
    );
  if (threads.length === 0)
    return (
      <Panel className="py-2 sm:py-2">
        <EmptyNote
          hint="Each email that reaches your connected address gets a short summary and next steps here."
          title="No incoming emails yet"
        />
      </Panel>
    );
  return (
    <Panel className="py-2 sm:py-2">
      <ul className="divide-y divide-border">
        {threads.map((t) => (
          <li
            className="grid gap-x-8 gap-y-3 py-5 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]"
            key={t.id}
          >
            <div className="min-w-0">
              <h3 className="font-medium break-words">{t.subject}</h3>
              <p className="text-sm break-words text-muted-foreground">
                {t.from}
              </p>
              <p className="text-sm text-muted-foreground tabular-nums">
                {format(new Date(t.receivedAt), "d MMM yyyy, h:mm a")}
              </p>
              {t.aiReplySent && (
                <p className="mt-1 text-sm">The agent replied by email</p>
              )}
            </div>
            {t.summary ? (
              <div className="min-w-0">
                <p className="max-w-prose">{t.summary.summary}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <StatusTag>{t.summary.intent || "General"}</StatusTag>
                  <StatusTag tone={SENTIMENT_TONE(t.summary.sentiment)}>
                    {t.summary.sentiment || "Neutral"}
                  </StatusTag>
                </div>
                {t.summary.actionItems && t.summary.actionItems.length > 0 && (
                  <>
                    <h4 className="mt-3 text-sm font-medium">Next steps</h4>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-sm text-muted-foreground marker:text-muted-foreground">
                      {t.summary.actionItems.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                No summary for this email.
              </p>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
