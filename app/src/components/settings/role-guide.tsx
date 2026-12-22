import { Panel, PanelHeader } from "@/components/ui/panel";

const ROLES = [
  {
    name: "Owner",
    can: "Everything, including the subscription, deleting the workspace and passing on ownership.",
  },
  {
    name: "Admin",
    can: "Manage members, WhatsApp, API keys, templates, automations, flows, broadcasts and AI agents.",
  },
  {
    name: "Agent",
    can: "Answer chats in the inbox, see contacts, use quick replies and get notifications.",
  },
  {
    name: "Viewer",
    can: "See the dashboard, numbers and conversations, without sending or changing anything.",
  },
];

export function RoleGuide() {
  return (
    <Panel className="mt-4">
      <PanelHeader title="What each role can do" />
      <dl className="mt-3 divide-y divide-border">
        {ROLES.map((r) => (
          <div
            className="grid gap-x-6 py-3 sm:grid-cols-[6rem_minmax(0,1fr)]"
            key={r.name}
          >
            <dt className="font-medium">{r.name}</dt>
            <dd className="max-w-prose text-muted-foreground">{r.can}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}
