"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  CONVERSATION_SELECT,
  matchesContactFilters,
  normalizeConversations,
} from "@/lib/inbox/conversations";
import { cn } from "@/lib/utils";
import type { Conversation, ConversationStatus, Tag } from "@/types";
import { Search, ChevronDown, X, Mail, WhatsappLogo } from "@/components/icons";
import { SmoothTabs } from "@/components/kokonutui/smooth-tabs";
import { PersonAvatar } from "@/components/ui/person-avatar";
import { differenceInCalendarDays, format, isToday } from "date-fns";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ScrollArea } from "@/components/ui/scroll-area";

interface ConversationListProps {
  activeConversationId: string | null;
  onSelect: (conversation: Conversation) => void;
  conversations: Conversation[];
  onConversationsLoaded: (conversations: Conversation[]) => void;
  /**
   * Increment to force the fetch effect below to refire. The parent
   * bumps this on realtime reconnect / tab visibility → visible so the
   * list catches up on any events sent while the WS was disconnected
   * or the tab was throttled. Optional so existing callers keep working.
   */
  resyncToken?: number;
}

type InboxFilter = ConversationStatus | "all" | "unread";

export function ConversationList({
  activeConversationId,
  onSelect,
  conversations,
  onConversationsLoaded,
  resyncToken = 0,
}: ConversationListProps) {
  const t = useTranslations("Inbox.conversationList");
  const router = useRouter();
  const FILTER_OPTIONS: { label: string; value: InboxFilter }[] = useMemo(
    () => [
      { label: t("filterAll"), value: "all" },
      { label: t("filterUnread"), value: "unread" },
      { label: t("filterOpen"), value: "open" },
      { label: t("filterPending"), value: "pending" },
      { label: t("filterClosed"), value: "closed" },
    ],
    [t],
  );

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<InboxFilter>("all");
  const [loading, setLoading] = useState(true);
  // Contact-based filters (issue #272). Tags use OR logic (a conversation
  // matches if its contact carries any selected tag), consistent with
  // Broadcast audience filtering. Company is an exact match on the field.
  const [tags, setTags] = useState<Tag[]>([]);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [selectedCompany, setSelectedCompany] = useState<string | null>(null);

  // Keep the latest callback in a ref so the fetch effect below can
  // have a stable, empty-dep identity. Previously the fetch useCallback
  // depended on `onConversationsLoaded`, which depends on the parent's
  // `deepLinkConvId` — so every URL change (including one the parent
  // triggered via router.replace after a click) caused a fresh
  // conversations fetch. That extra refetch was the trigger for the
  // deep-link auto-select running a second time and wiping the active
  // thread's messages.
  // Mutation lives in an effect (not render) per React 19's refs rule;
  // the fetch runs once on mount so it's fine to read the slightly
  // older value — the very next render updates the ref for any
  // subsequent async completion.
  const onConversationsLoadedRef = useRef(onConversationsLoaded);
  useEffect(() => {
    onConversationsLoadedRef.current = onConversationsLoaded;
  });

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;

    (async () => {
      const { data, error } = await supabase
        .from("conversations")
        .select(CONVERSATION_SELECT)
        .order("last_message_at", { ascending: false });

      if (cancelled) return;

      if (error) {
        // Supabase errors have non-enumerable properties — log fields explicitly
        console.error("Failed to fetch conversations:", {
          message: error.message,
          details: error.details,
          hint: error.hint,
          code: error.code,
        });
        setLoading(false);
        return;
      }

      onConversationsLoadedRef.current(normalizeConversations(data ?? []));
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
    // `resyncToken` is included so the parent can force a refetch when
    // the realtime channel reconnects or the tab regains focus — catches
    // up on any events sent while the WS was disconnected or throttled.
  }, [resyncToken]);

  // Tag definitions for the filter picker — loaded once so labels/colours
  // stay stable regardless of which conversations happen to be loaded.
  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    (async () => {
      const { data } = await supabase.from("tags").select("*").order("name");
      if (!cancelled && data) setTags(data as Tag[]);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Company options are derived from the loaded conversations — there's no
  // separate companies table, and only companies with a live conversation
  // are worth offering as an inbox filter.
  const companies = useMemo(() => {
    const set = new Set<string>();
    for (const c of conversations) {
      const co = c.contact?.company?.trim();
      if (co) set.add(co);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [conversations]);

  const tagsById = useMemo(() => {
    const m = new Map<string, Tag>();
    for (const t of tags) m.set(t.id, t);
    return m;
  }, [tags]);

  const filtered = useMemo(() => {
    let result = conversations;

    if (filter === "unread") {
      result = result.filter((c) => c.unread_count > 0);
    } else if (filter !== "all") {
      result = result.filter((c) => c.status === filter);
    }

    // Contact-based filters (tags via OR logic, exact company match).
    if (selectedTagIds.length > 0 || selectedCompany !== null) {
      result = result.filter((c) =>
        matchesContactFilters(c, {
          tagIds: selectedTagIds,
          company: selectedCompany,
        }),
      );
    }

    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter((c) => {
        const name = c.contact?.name?.toLowerCase() ?? "";
        const phone = c.contact?.phone?.toLowerCase() ?? "";
        const lastMsg = c.last_message_text?.toLowerCase() ?? "";
        return name.includes(q) || phone.includes(q) || lastMsg.includes(q);
      });
    }

    return result;
  }, [conversations, filter, search, selectedTagIds, selectedCompany]);

  const toggleTag = useCallback((id: string) => {
    setSelectedTagIds((prev) =>
      prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id],
    );
  }, []);

  const clearContactFilters = useCallback(() => {
    setSelectedTagIds([]);
    setSelectedCompany(null);
  }, []);

  const hasContactFilters =
    selectedTagIds.length > 0 || selectedCompany !== null;

  const handleSearchChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setSearch(e.target.value);
    },
    [],
  );

  const handleSelect = useCallback(
    (conv: Conversation) => {
      onSelect(conv);
    },
    [onSelect],
  );

  const chip =
    "inline-flex h-8 max-w-40 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm text-muted-foreground transition-colors duration-150 hover:bg-secondary hover:text-foreground aria-pressed:bg-secondary aria-pressed:font-medium aria-pressed:text-foreground data-[active=true]:font-medium data-[active=true]:text-primary";

  return (
    <section
      aria-label={t("whatsapp")}
      className="flex h-full w-full flex-col lg:w-80 xl:w-88 2xl:w-92"
    >
      <div className="space-y-3 px-4 pt-1 pb-3 sm:px-6 lg:pr-4 lg:pl-8">
        <SmoothTabs
          items={[
            { id: "whatsapp", title: t("whatsapp"), icon: WhatsappLogo },
            { id: "email", title: t("email"), icon: Mail },
          ]}
          label={t("channel")}
          onChange={(id) => {
            if (id === "email") router.push("/broadcasts?channel=email");
          }}
          value="whatsapp"
        />
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label={t("searchPlaceholder")}
            className="h-10 pl-10"
            onChange={handleSearchChange}
            placeholder={t("searchPlaceholder")}
            type="search"
            value={search}
          />
        </div>

        <div
          aria-label={t("status")}
          className="no-scrollbar -mx-1 flex items-center gap-0.5 overflow-x-auto px-1"
          role="group"
        >
          {FILTER_OPTIONS.map((opt) => (
            <button
              aria-pressed={filter === opt.value}
              className={chip}
              key={opt.value}
              onClick={() => setFilter(opt.value)}
              type="button"
            >
              {opt.label}
            </button>
          ))}
        </div>

        {(tags.length > 0 || companies.length > 0) && (
          <div className="-mx-1 flex flex-wrap items-center gap-0.5 px-1">
            {tags.length > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger
                  className={chip}
                  data-active={selectedTagIds.length > 0}
                >
                  {t("tags")}
                  {selectedTagIds.length > 0 && (
                    <span className="tabular-nums">
                      {selectedTagIds.length}
                    </span>
                  )}
                  <ChevronDown className="size-4" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="max-h-72 w-56">
                  {tags.map((tag) => (
                    <DropdownMenuCheckboxItem
                      key={tag.id}
                      checked={selectedTagIds.includes(tag.id)}
                      onCheckedChange={() => toggleTag(tag.id)}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <TagSwatch color={tag.color} />
                        <span className="truncate">{tag.name}</span>
                      </span>
                    </DropdownMenuCheckboxItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}

            {companies.length > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger
                  className={chip}
                  data-active={selectedCompany !== null}
                >
                  <span className="truncate">
                    {selectedCompany ?? t("company")}
                  </span>
                  <ChevronDown className="size-3.5 shrink-0" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="max-h-72 w-56">
                  <DropdownMenuItem onClick={() => setSelectedCompany(null)}>
                    {t("allCompanies")}
                  </DropdownMenuItem>
                  {companies.map((co) => (
                    <DropdownMenuItem
                      key={co}
                      onClick={() => setSelectedCompany(co)}
                    >
                      <span className="truncate">{co}</span>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        )}

        {hasContactFilters && (
          <div className="flex flex-wrap items-center gap-1.5">
            {selectedTagIds.map((id) => {
              const tag = tagsById.get(id);
              return (
                <button
                  className="inline-flex h-7 items-center gap-1.5 rounded-md bg-primary-soft px-2 text-sm text-foreground transition-colors duration-150 hover:bg-primary-soft-2"
                  key={id}
                  onClick={() => toggleTag(id)}
                  type="button"
                >
                  <TagSwatch color={tag?.color} />
                  <span className="max-w-24 truncate">
                    {tag?.name ?? t("tags")}
                  </span>
                  <X className="size-4" />
                </button>
              );
            })}
            {selectedCompany && (
              <button
                className="inline-flex h-7 items-center gap-1.5 rounded-md bg-primary-soft px-2 text-sm text-foreground transition-colors duration-150 hover:bg-primary-soft-2"
                onClick={() => setSelectedCompany(null)}
                type="button"
              >
                <span className="max-w-32 truncate">{selectedCompany}</span>
                <X className="size-4" />
              </button>
            )}
            <button
              className="h-7 px-1.5 text-sm text-primary underline-offset-4 hover:underline"
              onClick={clearContactFilters}
              type="button"
            >
              {t("clearAll")}
            </button>
          </div>
        )}
      </div>

      {/* `min-h-0` lets the list scroll inside the space that is left. */}
      <ScrollArea className="min-h-0 flex-1">
        {loading ? (
          <ul aria-busy="true" className="px-2 sm:px-4 lg:pr-2 lg:pl-6">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <li className="flex animate-pulse items-center gap-3 p-3" key={i}>
                <span className="size-11 rounded-full bg-secondary" />
                <span className="flex-1 space-y-2">
                  <span className="block h-3.5 w-1/2 rounded bg-secondary" />
                  <span className="block h-3 w-4/5 rounded bg-secondary" />
                </span>
              </li>
            ))}
          </ul>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-10 lg:pl-8">
            <p className="font-medium">{t("noConversations")}</p>
            {conversations.length > 0 ? (
              <p className="mt-1 text-sm text-muted-foreground">
                {t("noConversationsHint")}
              </p>
            ) : null}
          </div>
        ) : (
          <ul className="flex flex-col gap-0.5 px-2 pb-4 sm:px-4 lg:pr-2 lg:pl-6">
            {filtered.map((conv) => (
              <ConversationItem
                key={conv.id}
                conversation={conv}
                isActive={conv.id === activeConversationId}
                onSelect={handleSelect}
                t={t}
              />
            ))}
          </ul>
        )}
      </ScrollArea>
    </section>
  );
}

/** Tag colours are picked by the team, so they stay as chosen. */
function TagSwatch({ color }: { color?: string }) {
  return (
    <span
      aria-hidden="true"
      className="size-2.5 shrink-0 rounded-[3px] bg-muted-foreground"
      style={color ? { backgroundColor: color } : undefined}
    />
  );
}

interface ConversationItemProps {
  conversation: Conversation;
  isActive: boolean;
  onSelect: (conversation: Conversation) => void;
  t: ReturnType<typeof useTranslations>;
}

function listTime(iso?: string) {
  if (!iso) return "";
  const at = new Date(iso);
  if (isToday(at)) return format(at, "h:mm a");
  if (differenceInCalendarDays(new Date(), at) < 7) return format(at, "EEE");
  return format(at, "d MMM");
}

function ConversationItem({
  conversation,
  isActive,
  onSelect,
  t,
}: ConversationItemProps) {
  const contact = conversation.contact;
  const displayName = contact?.name || contact?.phone || t("unknown");
  const unread = conversation.unread_count;
  const state =
    conversation.status === "pending"
      ? t("pendingTag")
      : conversation.status === "closed"
        ? t("closedTag")
        : null;

  return (
    <li>
      <button
        aria-current={isActive ? "true" : undefined}
        className={cn(
          "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors duration-100",
          isActive ? "bg-primary-soft-2" : "hover:bg-secondary",
        )}
        onClick={() => onSelect(conversation)}
        type="button"
      >
        <PersonAvatar
          className="size-11"
          name={displayName}
          src={contact?.avatar_url}
        />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-3">
            <span className={cn("truncate", unread > 0 && "font-medium")}>
              {displayName}
            </span>
            <span
              className={cn(
                "shrink-0 text-xs tabular-nums",
                unread > 0
                  ? "font-medium text-primary"
                  : "text-muted-foreground",
              )}
            >
              {listTime(conversation.last_message_at)}
            </span>
          </span>
          <span className="mt-0.5 flex items-center justify-between gap-2">
            <span
              className={cn(
                "truncate text-sm",
                unread > 0 ? "text-foreground" : "text-muted-foreground",
              )}
            >
              {conversation.last_message_text || t("noMessagesYet")}
            </span>
            {unread > 0 ? (
              <span
                aria-label={t("unreadCount", { count: unread })}
                className="grid h-5 min-w-5 shrink-0 place-items-center rounded-md bg-primary px-1.5 text-xs font-medium text-primary-foreground tabular-nums"
                role="img"
              >
                {unread > 99 ? "99+" : unread}
              </span>
            ) : state ? (
              <span
                className={cn(
                  "shrink-0 text-xs",
                  conversation.status === "pending"
                    ? "text-waiting"
                    : "text-muted-foreground",
                )}
              >
                {state}
              </span>
            ) : null}
          </span>
        </span>
      </button>
    </li>
  );
}
