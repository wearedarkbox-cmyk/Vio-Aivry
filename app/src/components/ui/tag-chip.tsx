import type { ReactNode } from "react";
import { X } from "@/components/icons";
import { cn } from "@/lib/utils";

/** The square of colour beside a tag or stage. The colour is the team's own. */
export function Swatch({
  color,
  className,
}: {
  color?: string | null;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-block size-2.5 shrink-0 rounded-[3px] bg-muted-foreground",
        className
      )}
      style={color ? { backgroundColor: color } : undefined}
    />
  );
}

/** A tag: its colour as a swatch, its name in ordinary text so it stays legible. */
export function TagChip({
  color,
  children,
  onRemove,
  removeLabel,
  className,
}: {
  color?: string | null;
  children: ReactNode;
  onRemove?: () => void;
  removeLabel?: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-6 max-w-full items-center gap-1.5 rounded-md bg-muted px-2 text-xs text-foreground",
        className
      )}
    >
      <Swatch color={color} />
      <span
        className="min-w-0 truncate"
        title={typeof children === "string" ? children : undefined}
      >
        {children}
      </span>
      {onRemove ? (
        <button
          aria-label={removeLabel}
          className="touch-target relative -mr-1 grid size-5 shrink-0 place-items-center rounded text-muted-foreground transition-colors duration-150 hover:text-foreground"
          onClick={onRemove}
          type="button"
        >
          <X className="size-3.5" />
        </button>
      ) : null}
    </span>
  );
}

export type Tone = "neutral" | "good" | "wait" | "bad" | "info";
const TONE: Record<Tone, string> = {
  neutral: "bg-muted text-muted-foreground",
  good: "bg-primary-soft text-primary",
  wait: "bg-waiting-soft text-waiting",
  bad: "bg-destructive/10 text-destructive",
  info: "bg-muted text-(--info-text)",
};

/** A state in words: Sent, Draft, Failed. Never a dot, never colour alone. */
export function StatusTag({
  tone = "neutral",
  children,
  className,
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1 rounded-md px-2 text-xs font-medium whitespace-nowrap",
        TONE[tone],
        className
      )}
    >
      {children}
    </span>
  );
}
