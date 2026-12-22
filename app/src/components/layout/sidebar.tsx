"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Suspense, useEffect } from "react";
import { SmoothDrawer } from "@/components/kokonutui/smooth-drawer";
import {
  isNavActive,
  NAV_GROUPS,
  type NavItem,
  SETTINGS_ITEM,
} from "@/components/layout/nav";
import { useAuth } from "@/hooks/use-auth";
import type { AccountRole } from "@/lib/auth/roles";
import { cn } from "@/lib/utils";

const ROLE_LABEL: Record<AccountRole, string> = {
  owner: "roleOwner",
  admin: "roleAdmin",
  agent: "roleAgent",
  viewer: "roleViewer",
};

interface NavCounts {
  /** Conversations with an unread customer message. */
  unreadChats: number;
  unreadNotifications: number;
}

interface SidebarProps extends NavCounts {
  /** The phone menu. Ignored on wide screens, where the band is always shown. */
  open?: boolean;
  onClose?: () => void;
}

export function Sidebar({ open = false, onClose, ...counts }: SidebarProps) {
  const t = useTranslations("Sidebar");
  const pathname = usePathname();

  // People open the menu to go somewhere, so it leaves once they have.
  useEffect(() => {
    onClose?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  return (
    <>
      <aside
        aria-label={t("primaryNav")}
        className="hidden w-60 shrink-0 flex-col bg-sidebar text-sidebar-foreground lg:flex"
      >
        <SidebarBody {...counts} />
      </aside>
      <SmoothDrawer
        onOpenChange={(next) => {
          if (!next) onClose?.();
        }}
        open={open}
        side="left"
        title={t("primaryNav")}
      >
        <SidebarBody {...counts} onNavigate={onClose} />
      </SmoothDrawer>
    </>
  );
}

function SidebarBody({
  onNavigate,
  ...counts
}: NavCounts & { onNavigate?: () => void }) {
  const t = useTranslations("Sidebar");
  const { profile, profileLoading, account, accountRole } = useAuth();

  // A solo account is named after its owner, so the name only says something
  // once the account is renamed or shared.
  const showAccount =
    !profileLoading && !!account?.name && account.name !== profile?.full_name;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-16 shrink-0 items-center px-6">
        <Link
          className="rounded-md outline-offset-4 focus-visible:outline-sidebar-ring"
          href="/dashboard"
          onClick={onNavigate}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            alt="Vio"
            className="h-8 w-auto brightness-0 invert"
            height={382}
            src="/logo.png"
            width={855}
          />
        </Link>
      </div>

      <Suspense fallback={<NavList channel={null} {...counts} />}>
        <NavListWithChannel {...counts} onNavigate={onNavigate} />
      </Suspense>

      {showAccount ? (
        <div className="shrink-0 border-t border-sidebar-border px-6 py-4">
          <p className="truncate text-sm font-medium" title={account?.name}>
            {account?.name}
          </p>
          {accountRole ? (
            <p className="text-xs text-sidebar-muted">
              {t(ROLE_LABEL[accountRole])}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function NavListWithChannel(props: NavCounts & { onNavigate?: () => void }) {
  const channel = useSearchParams().get("channel");
  return <NavList {...props} channel={channel} />;
}

function NavList({
  channel,
  unreadChats,
  unreadNotifications,
  onNavigate,
}: NavCounts & { channel: string | null; onNavigate?: () => void }) {
  const t = useTranslations("Sidebar");
  const pathname = usePathname();

  const countFor = (item: NavItem) => {
    if (item.href === "/inbox") {
      return {
        count: unreadChats,
        label: t("unreadConversations", { count: unreadChats }),
      };
    }
    if (item.href === "/notifications") {
      return {
        count: unreadNotifications,
        label: t("unreadNotifications", { count: unreadNotifications }),
      };
    }
    return { count: 0, label: "" };
  };

  const row = (item: NavItem) => {
    const active = isNavActive(item.href, pathname, channel);
    const { count, label } = countFor(item);
    const Icon = item.icon;
    return (
      <li key={item.href}>
        <Link
          aria-current={active ? "page" : undefined}
          className={cn(
            "flex h-11 items-center gap-3 rounded-lg px-3 text-sm transition-colors duration-150 focus-visible:outline-sidebar-ring lg:h-10",
            active
              ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
              : "text-sidebar-muted hover:bg-sidebar-accent/50 hover:text-sidebar-foreground",
          )}
          href={item.href}
          onClick={onNavigate}
        >
          <Icon
            aria-hidden="true"
            className="size-5 shrink-0"
            weight={active ? "fill" : "regular"}
          />
          <span className="flex-1 truncate">{t(item.labelKey)}</span>
          {item.beta ? (
            <span className="text-xs text-sidebar-muted">{t("beta")}</span>
          ) : null}
          {count > 0 ? (
            <span
              aria-label={label}
              className="grid h-5.5 min-w-5.5 place-items-center rounded-md bg-sidebar-primary px-1.5 text-xs font-medium text-sidebar-primary-foreground tabular-nums"
              role="img"
            >
              {count > 99 ? "99+" : count}
            </span>
          ) : null}
        </Link>
      </li>
    );
  };

  return (
    <nav className="scroll-quiet flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-3 pt-3 pb-4">
      {NAV_GROUPS.map((group) => (
        <ul className="flex flex-col gap-0.5" key={group[0].href}>
          {group.map(row)}
        </ul>
      ))}
      <ul className="mt-auto flex flex-col gap-0.5">{row(SETTINGS_ITEM)}</ul>
    </nav>
  );
}
