"use client";

import { format, formatDistanceToNowStrict, isToday } from "date-fns";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import {
  ArrowLeft,
  Loader2,
  PencilLine,
  RefreshCw,
  Search,
  Send,
} from "@/components/icons";
import { SmoothTabs } from "@/components/kokonutui/smooth-tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyNote } from "@/components/ui/panel";
import { PersonAvatar } from "@/components/ui/person-avatar";
import { StatusTag } from "@/components/ui/tag-chip";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

import { type EmailConversation, type EmailMessage, emailApi } from "./email";
import { SENTIMENT_TONE } from "./summary-list";
import { TestEmailDialog } from "./test-email-dialog";

type Filter = "all" | "ai" | "taken" | "unread";

const when = (iso: string) =>
  isToday(new Date(iso))
    ? format(new Date(iso), "h:mm a")
    : format(new Date(iso), "d MMM, h:mm a");

export function EmailChat({ onReceived }: { onReceived: () => void }) {
  const [items, setItems] = useState<EmailConversation[] | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  /** On a phone the list and the thread take turns. */
  const [threadOpen, setThreadOpen] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [testing, setTesting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    const data = await emailApi<{ conversations?: EmailConversation[] }>(
      "conversations",
    );
    const list = data?.conversations ?? [];
    setItems(list);
    setActiveId((id) =>
      id && list.some((c) => c.id === id) ? id : (list[0]?.id ?? null),
    );
    setRefreshing(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const replace = (next: EmailConversation) =>
    setItems((all) => all?.map((c) => (c.id === next.id ? next : c)) ?? all);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (items ?? []).filter((c) => {
      if (filter === "ai" && c.aiAutoReplyDisabled) return false;
      if (filter === "taken" && !c.aiAutoReplyDisabled) return false;
      if (filter === "unread" && !c.unread) return false;
      return (
        !q ||
        [c.contact.name, c.contact.email, c.subject].some((v) =>
          v?.toLowerCase().includes(q),
        )
      );
    });
  }, [items, filter, query]);

  const active = items?.find((c) => c.id === activeId) ?? null;

  return (
    <div className="flex h-[calc(100dvh-17rem)] min-h-[480px] overflow-hidden rounded-2xl bg-card">
      <div
        className={cn(
          "flex w-full flex-col lg:w-[340px] lg:shrink-0 lg:border-r lg:border-border",
          threadOpen && "max-lg:hidden",
        )}
      >
        <div className="space-y-3 p-4">
          <div className="flex gap-1">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label="Search email conversations"
                className="pl-9"
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name, email or subject"
                type="search"
                value={query}
              />
            </div>
            <Button
              aria-label="Refresh"
              className="size-10"
              disabled={refreshing}
              onClick={load}
              size="icon"
              variant="ghost"
            >
              <RefreshCw
                className={cn("size-4.5", refreshing && "animate-spin")}
              />
            </Button>
          </div>
          <SmoothTabs
            className="max-w-full"
            items={[
              { id: "all", title: "All" },
              { id: "ai", title: "AI" },
              { id: "taken", title: "Team" },
              { id: "unread", title: "Unread" },
            ]}
            label="Filter conversations"
            onChange={(id) => setFilter(id as Filter)}
            panelId="email-conversations"
            value={filter}
          />
        </div>
        <ul
          className="scroll-quiet min-h-0 flex-1 overflow-y-auto px-2 pb-2"
          id="email-conversations"
        >
          {items === null ? (
            [0, 1, 2].map((n) => (
              <li
                aria-hidden="true"
                className="m-2 h-14 animate-pulse rounded-lg bg-muted"
                key={n}
              />
            ))
          ) : shown.length === 0 ? (
            <li className="px-2">
              <EmptyNote
                hint={
                  items.length === 0
                    ? "Emails to your connected address land here."
                    : "Try another filter or search."
                }
                title={
                  items.length === 0
                    ? "No emails yet"
                    : "No conversations match"
                }
              />
            </li>
          ) : (
            shown.map((c) => {
              const last = c.messages.at(-1);
              return (
                <li key={c.id}>
                  <button
                    aria-current={c.id === activeId ? "true" : undefined}
                    className={cn(
                      "flex w-full gap-3 rounded-xl px-3 py-3 text-left transition-colors duration-150",
                      c.id === activeId
                        ? "lg:bg-primary-soft"
                        : "hover:bg-muted",
                    )}
                    onClick={() => {
                      setActiveId(c.id);
                      setThreadOpen(true);
                    }}
                    type="button"
                  >
                    <PersonAvatar
                      className={cn(c.id === activeId && "lg:bg-card")}
                      name={c.contact.name || c.contact.email}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span
                          className={cn(
                            "truncate",
                            c.unread ? "font-bold" : "font-medium",
                          )}
                        >
                          {c.contact.name || c.contact.email}
                        </span>
                        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                          {formatDistanceToNowStrict(new Date(c.lastMessageAt))}
                        </span>
                      </span>
                      <span className="block truncate text-sm">
                        {c.subject}
                      </span>
                      <span className="block truncate text-sm text-muted-foreground">
                        {last?.body}
                      </span>
                      {c.unread && <span className="sr-only">Unread</span>}
                    </span>
                  </button>
                </li>
              );
            })
          )}
        </ul>
        <div className="border-t border-border p-2">
          <Button
            className="w-full justify-start"
            onClick={() => setTesting(true)}
            variant="ghost"
          >
            Try it with a test email
          </Button>
        </div>
      </div>

      <div
        className={cn(
          "min-w-0 flex-1 flex-col",
          threadOpen ? "flex" : "hidden lg:flex",
        )}
      >
        {active ? (
          <Thread
            conversation={active}
            key={active.id}
            onBack={() => setThreadOpen(false)}
            onChange={replace}
          />
        ) : (
          <div className="flex flex-1 items-end bg-thread p-6">
            <EmptyNote
              hint="Choose a conversation to read it, take over from the agent, or reply."
              title="No conversation selected"
            />
          </div>
        )}
      </div>

      {testing && (
        <TestEmailDialog
          onClose={() => setTesting(false)}
          onReceived={async (c) => {
            setTesting(false);
            setFilter("all");
            setQuery("");
            await load();
            setActiveId(c.id);
            setThreadOpen(true);
            onReceived();
          }}
        />
      )}
    </div>
  );
}

function Thread({
  conversation: c,
  onChange,
  onBack,
}: {
  conversation: EmailConversation;
  onChange: (c: EmailConversation) => void;
  onBack: () => void;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<"takeover" | "draft" | "send" | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const paused = !!c.aiAutoReplyDisabled;
  const name = c.contact.name || c.contact.email;

  useEffect(() => {
    scrollRef.current?.scrollTo(0, scrollRef.current.scrollHeight);
  }, [c.messages.length]);

  async function takeover(pause: boolean) {
    setBusy("takeover");
    const data = await emailApi<{ conversation?: EmailConversation }>(
      `conversations/${c.id}/takeover`,
      pause ? { paused: true, agentName: "Support Agent" } : { paused: false },
    );
    setBusy(null);
    if (!data?.conversation) return;
    onChange(data.conversation);
    toast.success(
      pause
        ? "You're handling this one. The agent won't reply."
        : "The agent will reply to this customer again.",
    );
  }

  async function draft() {
    setBusy("draft");
    const data = await emailApi<{ draft?: string }>(
      `conversations/${c.id}/draft`,
      {},
    );
    setBusy(null);
    if (data?.draft) setText(data.draft);
  }

  async function send() {
    if (!text.trim()) return;
    setBusy("send");
    const data = await emailApi<{ conversation?: EmailConversation }>(
      `conversations/${c.id}/reply`,
      { text: text.trim(), agentName: "Support Agent" },
      "The reply didn't go out. Your text is still here.",
    );
    setBusy(null);
    if (!data?.conversation) return;
    onChange(data.conversation);
    setText("");
    toast.success(`Reply sent to ${c.contact.email}`);
  }

  return (
    <>
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-4 py-3 sm:px-5">
        <Button
          aria-label="Back to conversations"
          className="lg:hidden"
          onClick={onBack}
          size="icon"
          variant="ghost"
        >
          <ArrowLeft className="size-5" />
        </Button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-medium">{c.subject}</h2>
          <p className="truncate text-sm text-muted-foreground">
            {name}
            {c.contact.name && `, ${c.contact.email}`}
          </p>
        </div>
        <div className="flex items-center gap-3 max-sm:w-full max-sm:justify-between">
          <span className="text-sm text-muted-foreground">
            {paused
              ? `Handled by ${c.assignedAgent || "your team"}`
              : "The agent is replying"}
          </span>
          <Button
            disabled={busy === "takeover"}
            onClick={() => takeover(!paused)}
            size="sm"
            variant="outline"
          >
            {paused ? "Hand back to agent" : "Take over"}
          </Button>
        </div>
      </header>

      <div
        className="scroll-quiet min-h-0 flex-1 overflow-y-auto bg-thread px-4 py-5 sm:px-6"
        ref={scrollRef}
      >
        {c.summary?.summary && (
          <details className="group mb-5 max-w-[46rem] text-sm">
            <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 rounded-md">
              <span className="font-medium underline-offset-4 group-hover:underline">
                Summary and next steps
              </span>
              {c.summary.intent && <StatusTag>{c.summary.intent}</StatusTag>}
              {c.summary.sentiment && (
                <StatusTag tone={SENTIMENT_TONE(c.summary.sentiment)}>
                  {c.summary.sentiment}
                </StatusTag>
              )}
            </summary>
            <p className="mt-2 max-w-prose">{c.summary.summary}</p>
            {c.summary.actionItems && c.summary.actionItems.length > 0 && (
              <ul className="mt-2 list-disc space-y-0.5 pl-4">
                {c.summary.actionItems.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
          </details>
        )}
        <ol className="space-y-4">
          {c.messages.map((m) => (
            <Message key={m.id} message={m} name={name} />
          ))}
        </ol>
      </div>

      <div className="border-t border-border p-3 sm:p-4">
        <Textarea
          aria-label={`Reply to ${c.contact.email}`}
          className="max-h-48"
          onChange={(e) => setText(e.target.value)}
          placeholder={`Reply to ${name}`}
          rows={3}
          value={text}
        />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Button
            disabled={busy === "draft"}
            onClick={draft}
            size="sm"
            variant="ghost"
          >
            {busy === "draft" ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <PencilLine className="size-4" />
            )}
            Draft with AI
          </Button>
          {!paused && (
            <p className="text-sm text-muted-foreground max-sm:hidden">
              Sending a reply also takes over from the agent.
            </p>
          )}
          <Button
            className="ml-auto"
            disabled={!text.trim() || busy === "send"}
            onClick={send}
          >
            {busy === "send" ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Send className="size-4" />
            )}
            Send email
          </Button>
        </div>
      </div>
    </>
  );
}

function Message({
  message: m,
  name,
}: {
  message: EmailMessage;
  name: string;
}) {
  const customer = m.sender_type === "customer";
  const author = customer
    ? name
    : m.sender_type === "ai"
      ? "AI agent"
      : m.from?.split("<")[0].trim() || "Your team";
  return (
    <li
      className={cn(
        "flex max-w-[85%] flex-col",
        customer ? "items-start" : "ml-auto items-end",
      )}
    >
      <p className="mb-1 flex gap-2 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">{author}</span>
        <time className="tabular-nums" dateTime={m.sentAt}>
          {when(m.sentAt)}
        </time>
      </p>
      <p
        className={cn(
          "max-w-full rounded-2xl px-4 py-3 break-words whitespace-pre-wrap",
          customer ? "bg-card" : "bg-primary text-primary-foreground",
        )}
      >
        {m.body}
      </p>
    </li>
  );
}
