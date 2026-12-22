import {
  type AppIcon,
  Assistant,
  Bell,
  CalendarCheck,
  Kanban,
  LayoutDashboard,
  Mail,
  MessageSquare,
  Radio,
  Settings,
  Users,
  Workflow,
  Zap,
} from "@/components/icons";

export interface NavItem {
  href: string;
  /** Key in the `Sidebar` and `Header` messages. */
  labelKey: string;
  icon: AppIcon;
  beta?: boolean;
}

/** Same destinations and order as the current Vio build. */
export const NAV_GROUPS: NavItem[][] = [
  [
    { href: "/dashboard", labelKey: "dashboard", icon: LayoutDashboard },
    { href: "/inbox", labelKey: "inbox", icon: MessageSquare },
    { href: "/notifications", labelKey: "notifications", icon: Bell },
    { href: "/appointments", labelKey: "appointments", icon: CalendarCheck },
  ],
  [
    { href: "/contacts", labelKey: "contacts", icon: Users },
    { href: "/pipelines", labelKey: "pipelines", icon: Kanban },
    { href: "/broadcasts", labelKey: "broadcasts", icon: Radio },
    { href: "/broadcasts?channel=email", labelKey: "emailHub", icon: Mail },
  ],
  [
    { href: "/automations", labelKey: "automations", icon: Zap },
    { href: "/flows", labelKey: "flows", icon: Workflow, beta: true },
    { href: "/agents", labelKey: "aiAgents", icon: Assistant },
  ],
];

export const SETTINGS_ITEM: NavItem = {
  href: "/settings",
  labelKey: "settings",
  icon: Settings,
};

/** Broadcasts and Email Hub share a path, so the channel decides. */
export function isNavActive(href: string, pathname: string, channel: string | null) {
  const [path, query] = href.split("?");
  if (path === "/broadcasts") {
    const email = pathname === "/broadcasts" && channel === "email";
    return query ? email : pathname.startsWith(path) && !email;
  }
  return pathname === path || pathname.startsWith(`${path}/`);
}
