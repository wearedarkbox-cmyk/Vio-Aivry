"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import type { Notification } from "@/types";
import { Bell, CheckCheck, Loader2 } from "@/components/icons";
import { format, isToday, isYesterday } from "date-fns";
import { useTranslations } from "next-intl";
import { Skeleton } from "@/components/dashboard/skeleton";
import { SmoothTabs } from "@/components/kokonutui/smooth-tabs";
import {
  NOTIFICATION_ICON,
  NOTIFICATION_TONE,
  URGENT_TYPES,
} from "@/components/notifications/notification-kind";
import { EmptyNote, PageHeader, Panel } from "@/components/ui/panel";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

type Tab = "all" | "unread" | "urgent" | "assignments";

export default function NotificationsPage() {
  const router = useRouter();
  const t = useTranslations("Notifications");
  const [tab, setTab] = useState<Tab>("all");
  const { accountId } = useAuth();
  const [notifications, setNotifications] = useState<Notification[] | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const load = useCallback(async () => {
    if (!accountId) return;
    const supabase = createClient();
    const { data, error: fetchErr } = await supabase
      .from("notifications")
      .select("*")
      .eq("account_id", accountId)
      .order("created_at", { ascending: false })
      .limit(100);
    if (fetchErr) {
      setError(fetchErr.message);
      return;
    }
    setNotifications((data ?? []) as Notification[]);
  }, [accountId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  // Realtime — new assignments appear without a refresh, and a
  // "mark all read" fired from another tab/device stays in sync here.
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel("notifications-page")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications" },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const row = payload.new as Notification;
            setNotifications((prev) => {
              if (!prev) return [row];
              if (prev.some((n) => n.id === row.id)) return prev;
              return [row, ...prev];
            });
          } else if (payload.eventType === "UPDATE") {
            const row = payload.new as Notification;
            setNotifications((prev) =>
              prev?.map((n) => (n.id === row.id ? { ...n, ...row } : n)) ??
              prev,
            );
          } else if (payload.eventType === "DELETE") {
            const oldRow = payload.old as Partial<Notification>;
            setNotifications(
              (prev) => prev?.filter((n) => n.id !== oldRow.id) ?? prev,
            );
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const markRead = useCallback(
    async (id: string) => {
      // Optimistic — the row is already visually "read" by the time the
      // request lands, so the UI doesn't wait on the round-trip.
      setNotifications(
        (prev) =>
          prev?.map((n) =>
            n.id === id && !n.read_at
              ? { ...n, read_at: new Date().toISOString() }
              : n,
          ) ?? prev,
      );
      const supabase = createClient();
      const { error: updateErr } = await supabase
        .from("notifications")
        .update({ read_at: new Date().toISOString() })
        .eq("id", id)
        .is("read_at", null);
      if (updateErr) {
        toast.error(t("failOne"));
        load();
      }
    },
    [load, t],
  );

  const handleClick = useCallback(
    (n: Notification) => {
      if (!n.read_at) markRead(n.id);
      if (n.conversation_id) {
        router.push(`/inbox?c=${n.conversation_id}`);
      } else if (n.type === "appointment_booked") {
        router.push("/appointments");
      }
    },
    [markRead, router],
  );

  const unreadIds = notifications?.filter((n) => !n.read_at).map((n) => n.id) ?? [];

  const markAllRead = useCallback(async () => {
    if (unreadIds.length === 0) return;
    setMarkingAll(true);
    const now = new Date().toISOString();
    setNotifications(
      (prev) => prev?.map((n) => (n.read_at ? n : { ...n, read_at: now })) ?? prev,
    );
    const supabase = createClient();
    const { error: updateErr } = await supabase
      .from("notifications")
      .update({ read_at: now })
      .is("read_at", null);
    setMarkingAll(false);
    if (updateErr) {
      toast.error(t("failAll"));
      load();
    } else {
      toast.success(t("allRead"));
    }
  }, [unreadIds.length, load, t]);

  const isUrgent = (n: Notification) => URGENT_TYPES.includes(n.type);
  const visible = (notifications ?? []).filter((n) => {
    if (tab === "unread") return !n.read_at;
    if (tab === "urgent") return isUrgent(n);
    if (tab === "assignments") return n.type === "conversation_assigned";
    return true;
  });
  const urgentUnread =
    notifications?.filter((n) => !n.read_at && isUrgent(n)).length ?? 0;

  const groups: { label: string; rows: Notification[] }[] = [];
  for (const n of visible) {
    const at = new Date(n.created_at);
    const label = isToday(at)
      ? "Today"
      : isYesterday(at)
        ? "Yesterday"
        : format(at, "EEEE d MMMM");
    const last = groups[groups.length - 1];
    if (last?.label === label) last.rows.push(n);
    else groups.push({ label, rows: [n] });
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        actions={
          <Button
            disabled={unreadIds.length === 0 || markingAll}
            onClick={markAllRead}
            variant="outline"
          >
            {markingAll ? (
              <Loader2 className="size-4.5 animate-spin" />
            ) : (
              <CheckCheck className="size-4.5" />
            )}
            {t("markAll")}
          </Button>
        }
        description={t("description")}
        title={t("title")}
      />

      <SmoothTabs
        className="mt-6"
        items={[
          { id: "all", title: t("all") },
          { id: "unread", title: t("unread"), count: unreadIds.length },
          { id: "urgent", title: t("urgent"), count: urgentUnread },
          { id: "assignments", title: t("assignments") },
        ]}
        label={t("filter")}
        onChange={(id) => setTab(id as Tab)}
        panelId="notification-list"
        value={tab}
      />

      <div className="mt-6" id="notification-list" role="tabpanel">
        {error ? (
          <Panel>
            <p className="text-sm text-destructive">{error}</p>
            <Button
              className="mt-4"
              onClick={() => {
                setError(null);
                void load();
              }}
              variant="outline"
            >
              {t("retry")}
            </Button>
          </Panel>
        ) : notifications === null ? (
          <Panel aria-busy="true" className="space-y-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton className="h-12" key={i} />
            ))}
          </Panel>
        ) : visible.length === 0 ? (
          <Panel>
            <EmptyNote
              hint={tab === "urgent" ? t("emptyUrgentHint") : t("emptyHint")}
              title={
                tab === "unread"
                  ? t("emptyUnread")
                  : tab === "urgent"
                    ? t("emptyUrgent")
                    : t("empty")
              }
            />
          </Panel>
        ) : (
          <div className="space-y-6">
            {groups.map((group) => (
              <section key={group.label}>
                <h2 className="mb-2 px-1 text-sm text-muted-foreground">
                  {group.label}
                </h2>
                <ul className="divide-y divide-border overflow-hidden rounded-2xl bg-card">
                  {group.rows.map((n) => {
                    const Icon = NOTIFICATION_ICON[n.type] ?? Bell;
                    const unread = !n.read_at;
                    return (
                      <li key={n.id}>
                        <button
                          className="flex w-full items-start gap-4 px-5 py-4 text-left transition-colors duration-100 hover:bg-card-2 focus-visible:-outline-offset-2"
                          onClick={() => handleClick(n)}
                          type="button"
                        >
                          <Icon
                            aria-hidden="true"
                            className={cn(
                              "mt-0.5 size-5.5 shrink-0",
                              unread
                                ? (NOTIFICATION_TONE[n.type] ?? "text-primary")
                                : "text-muted-foreground",
                            )}
                            weight={unread ? "fill" : "regular"}
                          />
                          <span className="min-w-0 flex-1 wrap-anywhere">
                            <span
                              className={cn(
                                "block",
                                unread ? "font-medium" : "text-muted-foreground",
                              )}
                            >
                              {n.title}
                              {unread ? (
                                <span className="sr-only">, {t("isUnread")}</span>
                              ) : null}
                            </span>
                            {n.body ? (
                              <span className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">
                                {n.body}
                              </span>
                            ) : null}
                          </span>
                          <time
                            className="shrink-0 pt-0.5 text-sm text-muted-foreground tabular-nums"
                            dateTime={n.created_at}
                          >
                            {format(new Date(n.created_at), "h:mm a")}
                          </time>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
