"use client";

import { List, Reply } from "@/components/icons";
import { cn } from "@/lib/utils";
import type { InteractiveMessagePayload } from "@/lib/whatsapp/interactive";

/**
 * WhatsApp-style read-only render of an interactive message. Used both
 * in the builder's live preview and by the inbox message bubble so a
 * sent buttons/list message shows the same way it does on the phone.
 *
 * Purely presentational — the buttons/rows are not clickable here (the
 * customer taps them on their own device). Kept namespace-free (plain
 * English) so it can be dropped into the composer, the automation
 * builder, and the quick-replies manager without namespace coupling.
 */
export function InteractivePreview({
  payload,
  className,
  inBubble = false,
}: {
  payload: InteractiveMessagePayload;
  className?: string;
  /** Inside a chat bubble it uses the bubble's own colours, with no card. */
  inBubble?: boolean;
}) {
  const line = inBubble ? "border-current/25" : "border-border";
  const quiet = inBubble ? "opacity-85" : "text-muted-foreground";
  const choice = cn(
    "flex w-full items-center justify-center gap-1.5 border-t py-2 text-sm font-medium",
    line,
    !inBubble && "text-primary",
  );
  return (
    <div
      className={cn(
        "w-full max-w-[260px]",
        inBubble
          ? "min-w-48"
          : "overflow-hidden rounded-2xl bg-card text-foreground ring-1 ring-border",
        className,
      )}
    >
      <div className={inBubble ? "pb-2" : "px-3 py-2"}>
        {payload.header ? (
          <p className="mb-1 break-words text-sm font-medium">
            {payload.header}
          </p>
        ) : null}
        <p className="whitespace-pre-wrap break-words text-sm">
          {payload.body || (
            <span className="text-muted-foreground">Message body…</span>
          )}
        </p>
        {payload.footer ? (
          <p className={cn("mt-1 break-words text-xs", quiet)}>
            {payload.footer}
          </p>
        ) : null}
      </div>

      {payload.kind === "buttons" ? (
        <div className="flex flex-col">
          {payload.buttons.map((b, i) => (
            <button key={b.id || i} type="button" disabled className={choice}>
              <Reply className="size-4" />
              <span className="truncate">{b.title || "Button"}</span>
            </button>
          ))}
        </div>
      ) : (
        <button type="button" disabled className={choice}>
          <List className="size-4" />
          <span className="truncate">{payload.button_label || "Menu"}</span>
        </button>
      )}
    </div>
  );
}
