"use client";

import { initialsOf } from "@/components/kokonutui/account-menu";
import { useEffect, useState, type ReactNode } from "react";
import { ChevronRight } from "@/components/icons";
import { useTranslations } from "next-intl";

import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useTheme } from "@/hooks/use-theme";
import { THEMES } from "@/lib/themes";
import { CURRENCIES } from "@/lib/currency";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

import { SECTION_META, type SettingsSection } from "./settings-sections";
import { ROLE_META } from "./role-meta";

interface OverviewCounts {
  members: number | null;
  pendingInvites: number | null;
  templates: number | null;
  templatesPending: number | null;
  tags: number | null;
  customFields: number | null;
}

interface WhatsAppStatus {
  configured: boolean;
  connected: boolean;
}

export function SettingsOverview({
  onSelect,
}: {
  onSelect: (section: SettingsSection) => void;
}) {
  const {
    user,
    profile,
    accountId,
    accountRole,
    defaultCurrency,
    canManageMembers,
  } = useAuth();
  const { mode, theme } = useTheme();
  const t = useTranslations("Settings.overview");
  const tRoles = useTranslations("Settings.roles");
  const tSections = useTranslations("Settings.sections");

  const [counts, setCounts] = useState<OverviewCounts | null>(null);
  const [countsLoading, setCountsLoading] = useState(true);
  // WhatsApp status is tracked separately: its health check decrypts the
  // token and pings Meta, which is far slower than the cheap count
  // queries. Gating it independently keeps a slow/flaky Meta round-trip
  // from blanking the rest of the landing.
  const [whatsapp, setWhatsapp] = useState<WhatsAppStatus | null>(null);
  const [whatsappLoading, setWhatsappLoading] = useState(true);

  useEffect(() => {
    if (!user || !accountId) return;
    let cancelled = false;
    const supabase = createClient();
    const userId = user.id;
    const acctId = accountId;

    // Cheap counts — resolve fast, render immediately.
    (async () => {
      setCountsLoading(true);
      const [
        membersRes,
        invitesRes,
        templatesTotal,
        templatesPending,
        tagsRes,
        fieldsRes,
      ] = await Promise.allSettled([
        fetch("/api/account/members", { cache: "no-store" }).then((r) =>
          r.json(),
        ),
        canManageMembers
          ? fetch("/api/account/invitations", { cache: "no-store" }).then((r) =>
              r.json(),
            )
          : Promise.resolve(null),
        supabase
          .from("message_templates")
          .select("id", { count: "exact", head: true })
          .eq("user_id", userId),
        supabase
          .from("message_templates")
          .select("id", { count: "exact", head: true })
          .eq("user_id", userId)
          .eq("status", "PENDING"),
        supabase
          .from("tags")
          .select("id", { count: "exact", head: true })
          .eq("user_id", userId),
        supabase
          .from("custom_fields")
          .select("id", { count: "exact", head: true }),
      ]);

      if (cancelled) return;

      const members =
        membersRes.status === "fulfilled" &&
        Array.isArray(membersRes.value?.members)
          ? membersRes.value.members.length
          : null;
      const pendingInvites =
        invitesRes.status === "fulfilled" &&
        invitesRes.value &&
        Array.isArray(invitesRes.value.invitations)
          ? invitesRes.value.invitations.length
          : null;

      setCounts({
        members,
        pendingInvites,
        templates:
          templatesTotal.status === "fulfilled"
            ? (templatesTotal.value.count ?? null)
            : null,
        templatesPending:
          templatesPending.status === "fulfilled"
            ? (templatesPending.value.count ?? null)
            : null,
        tags:
          tagsRes.status === "fulfilled" ? (tagsRes.value.count ?? null) : null,
        customFields:
          fieldsRes.status === "fulfilled"
            ? (fieldsRes.value.count ?? null)
            : null,
      });
      setCountsLoading(false);
    })();

    // WhatsApp connection status — slower, independent.
    (async () => {
      setWhatsappLoading(true);
      const [row, health] = await Promise.allSettled([
        supabase
          .from("whatsapp_config")
          .select("phone_number_id")
          .eq("account_id", acctId)
          .maybeSingle(),
        fetch("/api/whatsapp/config", { cache: "no-store" }).then((r) =>
          r.json(),
        ),
      ]);
      if (cancelled) return;
      setWhatsapp({
        configured:
          row.status === "fulfilled" && !!row.value.data?.phone_number_id,
        connected: health.status === "fulfilled" && !!health.value?.connected,
      });
      setWhatsappLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [user?.id, accountId, canManageMembers]);

  const displayName = profile?.full_name || profile?.email || t("yourAccount");
  const initial = initialsOf(
    profile?.full_name || profile?.email || "U",
  );
  const roleMeta = accountRole ? ROLE_META[accountRole] : null;

  const currencyLabel =
    CURRENCIES.find((c) => c.code === defaultCurrency)?.label ??
    defaultCurrency;
  const themeName = THEMES.find((t) => t.id === theme)?.name ?? theme;
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

  // Per-tile loading + subtitle. `null` counts render as a graceful
  // fallback so a single failed query never blanks a tile.
  const tiles: {
    section: SettingsSection;
    loading: boolean;
    subtitle: ReactNode;
  }[] = [
    {
      section: "whatsapp",
      loading: whatsappLoading,
      subtitle: !whatsapp?.configured
        ? t("notSetup")
        : whatsapp.connected
          ? t("connected")
          : t("needsReconnecting"),
    },
    {
      section: "members",
      loading: countsLoading,
      subtitle:
        counts?.members == null
          ? t("viewTeamMembers")
          : `${t("membersCount", { count: counts.members })}${
              counts.pendingInvites
                ? `, ${t("pendingInvites", { count: counts.pendingInvites })}`
                : ""
            }`,
    },
    {
      section: "templates",
      loading: countsLoading,
      subtitle:
        counts?.templates == null
          ? t("manageTemplates")
          : `${t("templatesCount", { count: counts.templates })}${
              counts.templatesPending
                ? `, ${t("pendingReview", { count: counts.templatesPending })}`
                : ""
            }`,
    },
    {
      section: "deals",
      loading: false,
      subtitle: `${currencyLabel} (${defaultCurrency})`,
    },
    {
      section: "fields",
      loading: countsLoading,
      subtitle:
        counts?.tags == null && counts?.customFields == null
          ? t("tagsAndFields")
          : `${t("tagsCount", { count: counts?.tags ?? 0 })}, ${t(
              "fieldsCount",
              {
                count: counts?.customFields ?? 0,
              },
            )}`,
    },
    {
      section: "appearance",
      loading: false,
      subtitle: t("appearance", { mode: cap(mode), theme: themeName }),
    },
  ];

  return (
    <section>
      {/* Who is signed in */}
      <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-sidebar p-6 text-sidebar-foreground">
        <Avatar size="lg" className="size-14 bg-sidebar-accent">
          {profile?.avatar_url ? (
            <AvatarImage src={profile.avatar_url} alt={displayName} />
          ) : null}
          <AvatarFallback className="bg-sidebar-accent text-xl text-sidebar-foreground">
            {initial}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <div className="truncate text-2xl font-light">{displayName}</div>
          {profile?.email ? (
            <div className="truncate text-sm text-sidebar-muted">
              {profile.email}
            </div>
          ) : null}
        </div>
        {roleMeta ? (
          <span className="text-sm">{tRoles(accountRole!)}</span>
        ) : null}
      </div>

      {/* One row per area, with where it stands today */}
      <ul className="mt-4 divide-y divide-border overflow-hidden rounded-2xl bg-card">
        {tiles.map(({ section, loading, subtitle }) => {
          const Icon = SECTION_META[section].icon;
          return (
            <li key={section}>
              <button
                type="button"
                onClick={() => onSelect(section)}
                className="group flex w-full items-center gap-4 px-6 py-4 text-left transition-colors duration-150 hover:bg-card-2 focus-visible:-outline-offset-2"
              >
                <Icon className="size-5 shrink-0 text-primary" />
                <span className="grid min-w-0 flex-1 gap-x-6 sm:grid-cols-[13rem_minmax(0,1fr)] sm:items-baseline">
                  <span className="text-base">{tSections(section)}</span>
                  <span className="truncate text-sm text-muted-foreground">
                    {loading ? t("loading") : subtitle}
                  </span>
                </span>
                <ChevronRight className="size-4.5 shrink-0 text-muted-foreground" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
