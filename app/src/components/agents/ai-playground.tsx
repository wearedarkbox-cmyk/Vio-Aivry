"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Loader2, RotateCcw, Send } from "@/components/icons";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { LATENCY_MODES, PERSONAS } from "@/lib/ai/providers";

interface Turn {
  role: "user" | "assistant";
  content: string;
  /** assistant-only: the agent signalled a human handoff on this turn. */
  handoff?: boolean;
}

export function AiPlayground({ onGoToSetup }: { onGoToSetup?: () => void }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [persona, setPersona] = useState("human_empathetic");
  const [pace, setPace] = useState("natural_human");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/ai/config")
      .then((res) => res.json())
      .then((data) => {
        if (data.fluency_config?.persona)
          setPersona(data.fluency_config.persona);
        if (data.fluency_config?.latencyMode)
          setPace(data.fluency_config.latencyMode);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [turns, sending]);

  const send = async () => {
    const text = input.trim();
    if (!text || sending) return;

    const next: Turn[] = [...turns, { role: "user", content: text }];
    setTurns(next);
    setInput("");
    setSending(true);
    try {
      const res = await fetch("/api/ai/playground", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // Send only role+content — the server ignores anything else.
        body: JSON.stringify({
          messages: next.map((t) => ({ role: t.role, content: t.content })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.code === "ai_not_configured") {
          toast.error("The agent is not set up yet. Finish Setup first.");
        } else {
          toast.error(data.error ?? "Couldn't get a reply.");
        }
        // Roll the unsent user turn back so the transcript stays clean.
        setTurns(turns);
        setInput(text);
        return;
      }
      setTurns([
        ...next,
        {
          role: "assistant",
          content:
            typeof data.reply === "string" && data.reply.trim()
              ? data.reply
              : "",
          handoff: Boolean(data.handoff),
        },
      ]);
    } catch {
      toast.error("Couldn't reach the agent.");
      setTurns(turns);
      setInput(text);
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void send();
    }
  };

  const personaLabel =
    PERSONAS.find((p) => p.value === persona)?.label ?? PERSONAS[0].label;
  const paceLabel =
    LATENCY_MODES.find((m) => m.value === pace)?.label ??
    LATENCY_MODES[1].label;

  return (
    <div className="flex h-[calc(100dvh-17rem)] min-h-[420px] flex-col overflow-hidden rounded-2xl bg-card">
      <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-3">
        <p className="min-w-0 text-sm text-muted-foreground">
          Tone: <span className="text-foreground">{personaLabel}</span>
          <span className="ml-4 inline-block">
            Reply time: <span className="text-foreground">{paceLabel}</span>
          </span>
        </p>
        <Button
          disabled={turns.length === 0 || sending}
          onClick={() => setTurns([])}
          size="sm"
          variant="ghost"
        >
          <RotateCcw className="size-4" /> Reset
        </Button>
      </div>

      <div
        aria-live="polite"
        className="scroll-quiet flex-1 space-y-3 overflow-y-auto bg-thread p-5"
        ref={scrollRef}
      >
        {turns.length === 0 && (
          <div className="flex h-full max-w-sm flex-col items-start justify-end">
            <p className="text-xl font-light">Write as a customer would</p>
            <p className="mt-1 text-sm text-muted-foreground">
              The agent answers from your knowledge base, and hands over to a
              person just as it would in the inbox.
            </p>
            {onGoToSetup && (
              <Button
                className="mt-3"
                onClick={onGoToSetup}
                size="sm"
                variant="outline"
              >
                Open setup
              </Button>
            )}
          </div>
        )}

        {turns.map((t, i) => (
          <div
            className={cn(
              "flex",
              t.role === "user" ? "justify-start" : "justify-end",
            )}
            key={i}
          >
            <div
              className={cn(
                "max-w-[80%] rounded-2xl px-4 py-2.5",
                t.role === "user"
                  ? "rounded-bl-md bg-card"
                  : "rounded-br-md bg-primary text-primary-foreground",
              )}
            >
              {t.content && (
                <p className="break-words whitespace-pre-wrap">{t.content}</p>
              )}
              {t.role === "assistant" && t.handoff && (
                <p className={cn("text-sm", t.content && "mt-1.5")}>
                  The agent would hand this chat to a person here.
                </p>
              )}
            </div>
          </div>
        ))}

        {sending && (
          <p className="flex items-center justify-end gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Writing a reply
          </p>
        )}
      </div>

      <div className="flex items-end gap-2 border-t border-border p-3">
        <Textarea
          aria-label="Customer message"
          className="max-h-40 min-h-10 flex-1 resize-none"
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Type a customer message"
          rows={1}
          value={input}
        />
        <Button
          aria-label="Send"
          className="size-10 shrink-0"
          disabled={!input.trim() || sending}
          onClick={send}
          size="icon"
        >
          <Send className="size-5" />
        </Button>
      </div>
    </div>
  );
}
