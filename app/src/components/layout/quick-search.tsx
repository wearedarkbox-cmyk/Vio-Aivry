"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Briefcase,
  MessageSquare,
  Moon,
  Radio,
  Sun,
  UserPlus,
  Zap,
} from "@/components/icons";
import ActionSearchBar, {
  type CommandItem,
} from "@/components/kokonutui/command-palette";
import { NAV_GROUPS, SETTINGS_ITEM } from "@/components/layout/nav";
import { useTheme } from "@/hooks/use-theme";
import { createClient } from "@/lib/supabase/client";

const ICON = "size-4.5";
const MIN_QUERY = 2;
const DEBOUNCE_MS = 180;
// Characters that have a meaning inside a PostgREST `or` filter.
const FILTER_CHARS = /[%_,().*\\"']/g;

interface ChatHit {
  id: string;
  contact:
    | { name: string | null; phone: string }
    | { name: string | null; phone: string }[]
    | null;
}

/**
 * The search field in the header. Jumps to any page, starts the common jobs
 * and finds a chat by the customer's name or number. ⌘K opens it anywhere.
 */
export function QuickSearch({ className }: { className?: string }) {
  const router = useRouter();
  const t = useTranslations("Header");
  const tNav = useTranslations("Sidebar");
  const tActions = useTranslations("Dashboard.quickActions");
  const { mode, toggleMode } = useTheme();
  const [query, setQuery] = useState("");
  const [chats, setChats] = useState<CommandItem[]>([]);
  const request = useRef(0);

  useEffect(() => {
    const term = query.replace(FILTER_CHARS, " ").trim();
    request.current += 1;
    const id = request.current;
    const timer = window.setTimeout(async () => {
      if (term.length < MIN_QUERY) {
        setChats([]);
        return;
      }
      const { data } = await createClient()
        .from("conversations")
        .select("id, contact:contacts!inner(name, phone)")
        .or(`name.ilike.%${term}%,phone.ilike.%${term}%`, {
          referencedTable: "contacts",
        })
        .order("last_message_at", { ascending: false })
        .limit(5);
      if (id !== request.current) {
        return;
      }
      setChats(
        ((data ?? []) as unknown as ChatHit[]).map((row) => {
          const contact = Array.isArray(row.contact)
            ? row.contact[0]
            : row.contact;
          return {
            id: `chat-${row.id}`,
            label: contact?.name || contact?.phone || "",
            keywords: [contact?.phone ?? ""],
            group: "Chats",
            href: `/inbox?c=${row.id}`,
            icon: <MessageSquare className={ICON} />,
          };
        }),
      );
    }, DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [query]);

  const items = useMemo<CommandItem[]>(
    () => [
      ...chats,
      ...[...NAV_GROUPS.flat(), SETTINGS_ITEM].map(
        ({ href, labelKey, icon: Icon }) => ({
          id: href,
          label: tNav(labelKey),
          group: "Go to",
          href,
          icon: <Icon className={ICON} />,
        }),
      ),
      {
        id: "new-contact",
        label: tActions("newContact"),
        group: "Start",
        href: "/contacts",
        icon: <UserPlus className={ICON} />,
      },
      {
        id: "new-deal",
        label: tActions("newDeal"),
        group: "Start",
        href: "/pipelines",
        icon: <Briefcase className={ICON} />,
      },
      {
        id: "new-broadcast",
        label: tActions("newBroadcast"),
        group: "Start",
        href: "/broadcasts/new",
        icon: <Radio className={ICON} />,
      },
      {
        id: "new-automation",
        label: tActions("newAutomation"),
        group: "Start",
        href: "/automations/new",
        icon: <Zap className={ICON} />,
      },
      {
        id: "theme",
        label: mode === "dark" ? "Use light theme" : "Use dark theme",
        group: "Start",
        keywords: ["appearance", "mode", "dark", "light"],
        icon:
          mode === "dark" ? (
            <Sun className={ICON} />
          ) : (
            <Moon className={ICON} />
          ),
      },
    ],
    [chats, mode, tActions, tNav],
  );

  return (
    <ActionSearchBar
      className={className}
      items={items}
      label={t("searchLabel")}
      onQueryChange={setQuery}
      onSelect={(item) => {
        if (item.id === "theme") {
          toggleMode();
        } else if (item.href) {
          router.push(item.href);
        }
      }}
      placeholder={t("search")}
      shortcut
    />
  );
}
