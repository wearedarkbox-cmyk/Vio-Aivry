"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { Header } from "@/components/layout/header";
import { Sidebar } from "@/components/layout/sidebar";
import { PresenceHeartbeat } from "@/components/presence/presence-heartbeat";
import { AuthProvider, useAuth } from "@/hooks/use-auth";
import { useTotalUnread } from "@/hooks/use-total-unread";
import { useUnreadNotifications } from "@/hooks/use-unread-notifications";
import { cn } from "@/lib/utils";

/** Screens that manage their own scrolling and use the full area. */
const FULL_BLEED = [
  /^\/inbox/,
  /^\/flows\/[^/]+$/,
  /^\/automations\/new$/,
  /^\/automations\/[^/]+\/edit$/,
];

function DashboardShellInner({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
    }
  }, [user, loading, router]);

  if (loading) {
    return <ShellSkeleton />;
  }
  if (!user) {
    return null;
  }
  return <Shell>{children}</Shell>;
}

/** Mounted only once someone is signed in, so the live counts start then. */
function Shell({ children }: { children: React.ReactNode }) {
  const t = useTranslations("Header");
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const unreadChats = useTotalUnread();
  const unreadNotifications = useUnreadNotifications();
  const fullBleed = FULL_BLEED.some((path) => path.test(pathname));

  return (
    <div className="flex h-dvh overflow-hidden bg-background">
      <a
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-60 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2.5 focus:text-sm focus:font-medium focus:text-primary-foreground"
        href="#content"
      >
        {t("skip")}
      </a>
      <PresenceHeartbeat />
      <Sidebar
        onClose={closeMenu}
        open={menuOpen}
        unreadChats={unreadChats}
        unreadNotifications={unreadNotifications}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          onOpenSidebar={() => setMenuOpen(true)}
          unreadNotifications={unreadNotifications}
        />
        <main
          className={cn(
            "min-h-0 flex-1 outline-none",
            fullBleed
              ? "overflow-hidden"
              : "scroll-quiet overflow-y-auto px-4 pt-3 pb-12 sm:px-6 lg:px-8"
          )}
          id="content"
          tabIndex={-1}
        >
          {fullBleed ? (
            children
          ) : (
            <div className="mx-auto w-full max-w-[1360px]">{children}</div>
          )}
        </main>
      </div>
    </div>
  );
}

/** The frame of the app, so nothing jumps when the account has loaded. */
function ShellSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading"
      className="flex h-dvh bg-background"
      role="status"
    >
      <div className="hidden w-60 shrink-0 bg-sidebar lg:block">
        <div className="flex h-16 items-center px-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            alt=""
            className="h-8 w-auto brightness-0 invert"
            height={382}
            src="/logo.png"
            width={855}
          />
        </div>
      </div>
      <div className="flex-1 animate-pulse space-y-6 px-4 pt-3 sm:px-8">
        <div className="h-11 max-w-md rounded-xl bg-secondary" />
        <div className="h-9 w-72 max-w-full rounded-lg bg-secondary" />
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="h-80 rounded-2xl bg-card lg:col-span-7" />
          <div className="h-80 rounded-2xl bg-card lg:col-span-5" />
        </div>
      </div>
    </div>
  );
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <DashboardShellInner>{children}</DashboardShellInner>
    </AuthProvider>
  );
}
