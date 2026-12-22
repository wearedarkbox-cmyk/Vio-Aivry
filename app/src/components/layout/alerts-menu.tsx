"use client";

import { formatDistanceToNowStrict } from "date-fns";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useState } from "react";
import { Bell } from "@/components/icons";
import NotificationStack, {
  type StackNotification,
} from "@/components/kokonutui/notification-stack";
import {
  NOTIFICATION_ICON,
  NOTIFICATION_TONE,
} from "@/components/notifications/notification-kind";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useAuth } from "@/hooks/use-auth";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import type { Notification } from "@/types";

const SHOWN = 5;

/** The bell: unread alerts as a stack that fans out, each one swiped away. */
export function AlertsMenu({ unread }: { unread: number }) {
  const t = useTranslations("Header");
  const router = useRouter();
  const { accountId } = useAuth();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Notification[] | null>(null);
  const [opened, setOpened] = useState(0);

  const load = useCallback(async () => {
    if (!accountId) return;
    const { data } = await createClient()
      .from("notifications")
      .select("*")
      .eq("account_id", accountId)
      .is("read_at", null)
      .order("created_at", { ascending: false })
      .limit(SHOWN);
    setRows((data ?? []) as Notification[]);
  }, [accountId]);

  const markRead = async (id: string) => {
    await createClient()
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", id)
      .is("read_at", null);
  };

  const cards: StackNotification[] = (rows ?? []).map((row) => {
    const Icon = NOTIFICATION_ICON[row.type] ?? Bell;
    return {
      id: row.id,
      app: t("notifications"),
      title: row.title,
      body: row.body ?? "",
      time: formatDistanceToNowStrict(new Date(row.created_at)),
      icon: (
        <Icon
          className={cn("mt-0.5 size-5", NOTIFICATION_TONE[row.type])}
          weight="fill"
        />
      ),
    };
  });

  return (
    <Popover
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setOpened((n) => n + 1);
          setRows(null);
          void load();
        }
      }}
      open={open}
    >
      <PopoverTrigger
        aria-label={`${t("alerts")}: ${unread}`}
        className="relative grid size-11 place-items-center rounded-xl text-muted-foreground transition-colors duration-150 hover:bg-secondary hover:text-foreground"
      >
        <Bell className="size-5.5" />
        {unread > 0 ? (
          <span className="absolute top-1 right-0.5 grid h-4.5 min-w-4.5 place-items-center rounded-md bg-primary px-1 text-xs leading-none font-medium text-primary-foreground tabular-nums">
            {unread > 9 ? "9+" : unread}
          </span>
        ) : null}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-92 max-w-[calc(100vw-1rem)] gap-3 bg-background p-4"
        sideOffset={8}
      >
        {rows === null ? (
          <div className="h-24 animate-pulse rounded-2xl bg-card" />
        ) : (
          <NotificationStack
            className="max-w-none"
            key={`${opened}-${rows.length}`}
            labels={{
              title: t("alerts"),
              showAll: t("showAll"),
              showLess: t("showLess"),
              empty: t("caughtUp"),
              dismiss: t("dismiss"),
            }}
            notifications={cards}
            onDismiss={(id) => void markRead(id)}
            onSelect={(id) => {
              const row = rows.find((r) => r.id === id);
              void markRead(id);
              setOpen(false);
              if (row?.conversation_id) {
                router.push(`/inbox?c=${row.conversation_id}`);
              }
            }}
          />
        )}
        <Link
          className="self-start text-sm font-medium text-primary underline-offset-4 hover:underline"
          href="/notifications"
          onClick={() => setOpen(false)}
        >
          {t("allNotifications")}
        </Link>
      </PopoverContent>
    </Popover>
  );
}
