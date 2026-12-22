"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { Menu, MessageSquare, Settings, User } from "@/components/icons";
import AccountMenu from "@/components/kokonutui/account-menu";
import { AlertsMenu } from "@/components/layout/alerts-menu";
import { QuickSearch } from "@/components/layout/quick-search";
import { buttonVariants } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { useTheme } from "@/hooks/use-theme";
import { cn } from "@/lib/utils";

const ROLE_KEY = {
  owner: "roleOwner",
  admin: "roleAdmin",
  agent: "roleAgent",
  viewer: "roleViewer",
} as const;

interface HeaderProps {
  onOpenSidebar?: () => void;
  unreadNotifications: number;
}

export function Header({ onOpenSidebar, unreadNotifications }: HeaderProps) {
  const t = useTranslations("Header");
  const tNav = useTranslations("Sidebar");
  const { profile, accountRole, signOut } = useAuth();
  const { mode, setMode } = useTheme();

  return (
    <header className="relative z-20 flex h-16 shrink-0 items-center gap-1.5 px-3 sm:gap-2 sm:px-6 lg:px-8">
      <button
        aria-label={t("openMenu")}
        className="-ml-1 grid size-11 shrink-0 place-items-center rounded-xl text-foreground transition-colors duration-150 hover:bg-secondary lg:hidden"
        onClick={onOpenSidebar}
        type="button"
      >
        <Menu className="size-6" />
      </button>

      <QuickSearch className="min-w-0 flex-1 lg:max-w-md" />

      <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1.5">
        <Link
          className={cn(
            buttonVariants({ variant: "ghost" }),
            "hidden h-11 rounded-xl hover:bg-secondary md:inline-flex",
          )}
          href="/inbox"
        >
          <MessageSquare className="size-5" />
          {t("quickChat")}
        </Link>
        <AlertsMenu unread={unreadNotifications} />
        <AccountMenu
          avatarUrl={profile?.avatar_url}
          email={profile?.email ?? ""}
          items={[
            {
              label: t("menuProfile"),
              href: "/settings?tab=profile",
              icon: <User className="size-4.5" />,
            },
            {
              label: t("menuSettings"),
              href: "/settings?tab=whatsapp",
              icon: <Settings className="size-4.5" />,
            },
          ]}
          labels={{
            open: t("openAccountMenu"),
            signOut: t("menuSignOut"),
            theme: t("theme"),
            light: t("light"),
            dark: t("dark"),
          }}
          name={profile?.full_name || profile?.email || t("defaultUser")}
          onSignOut={signOut}
          onThemeChange={setMode}
          role={accountRole ? tNav(ROLE_KEY[accountRole]) : undefined}
          theme={mode}
        />
      </div>
    </header>
  );
}
