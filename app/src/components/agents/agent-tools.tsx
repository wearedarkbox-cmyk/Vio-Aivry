"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { PasswordInput } from "@/components/auth/password-input";
import { ExternalLink, Loader2 } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Panel } from "@/components/ui/panel";
import { Switch } from "@/components/ui/switch";
import { StatusTag } from "@/components/ui/tag-chip";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/use-auth";
import { canEditSettings } from "@/lib/auth/roles";

import { Field, Segments, ToggleRow } from "./fields";

/*
 * What the agent can use while it replies. Saved as `tools_config` on
 * /api/ai/config, in the shape the Vio server already reads.
 */
const EMPTY = {
  googleCalendar: {
    enabled: false,
    connectionMode: "url",
    bookingUrl: "",
    apiKey: "",
    calendarId: "",
    checkAvailability: true,
    customInstructions: "",
    timezone: "",
  },
  calendly: {
    enabled: false,
    connectionMode: "url",
    bookingUrl: "",
    apiKey: "",
    webhookUrl: "",
    eventTypes: "",
    customInstructions: "",
  },
  mail: {
    enabled: false,
    connectionMode: "direct",
    notificationEmail: "",
    webhookUrl: "",
    customInstructions: "",
  },
  customWebhook: {
    enabled: false,
    name: "",
    url: "",
    method: "POST",
    authHeader: "",
    description: "",
  },
};
type Tools = typeof EMPTY;

const text = (v: unknown) => (typeof v === "string" ? v : "");

/** Turns whatever is stored, including older shapes, into form values. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function fromServer(raw: any): Tools {
  const g = raw?.googleCalendar ?? {};
  const c = raw?.calendly ?? {};
  const m = raw?.mail ?? {};
  const w = raw?.customWebhook ?? {};
  return {
    googleCalendar: {
      enabled: Boolean(g.enabled),
      connectionMode:
        g.connectionMode || (g.apiKey || g.calendarId ? "api" : "url"),
      bookingUrl: text(g.bookingUrl),
      apiKey: text(g.apiKey),
      calendarId: text(g.calendarId),
      checkAvailability: g.checkAvailability !== false,
      customInstructions: text(g.customInstructions),
      timezone: text(g.timezone),
    },
    calendly: {
      enabled: Boolean(c.enabled),
      connectionMode:
        c.connectionMode === "api" ||
        c.connectionMode === "webhook" ||
        c.apiKey ||
        c.webhookUrl
          ? "api"
          : "url",
      bookingUrl: text(c.bookingUrl),
      apiKey: text(c.apiKey),
      webhookUrl: text(c.webhookUrl),
      eventTypes: Array.isArray(c.eventTypes)
        ? c.eventTypes.join(", ")
        : text(c.eventTypes),
      customInstructions: text(c.customInstructions),
    },
    mail: {
      enabled: Boolean(m.enabled),
      connectionMode:
        m.connectionMode === "webhook" || (m.webhookUrl && !m.notificationEmail)
          ? "webhook"
          : "direct",
      notificationEmail: text(m.notificationEmail),
      webhookUrl: text(m.webhookUrl),
      customInstructions: text(m.customInstructions),
    },
    customWebhook: {
      enabled: Boolean(w.enabled),
      name: text(w.name),
      url: text(w.url),
      method: w.method ?? "POST",
      authHeader: text(w.authHeader),
      description: text(w.description),
    },
  };
}

const orNone = (v: string) => v.trim() || undefined;

function toServer({
  googleCalendar: g,
  calendly: c,
  mail: m,
  customWebhook: w,
}: Tools) {
  return {
    googleCalendar: {
      enabled: g.enabled,
      connectionMode: g.connectionMode,
      bookingUrl: g.connectionMode === "url" ? orNone(g.bookingUrl) : undefined,
      apiKey: g.connectionMode === "api" ? orNone(g.apiKey) : undefined,
      calendarId: g.connectionMode === "api" ? orNone(g.calendarId) : undefined,
      checkAvailability:
        g.connectionMode === "api" ? g.checkAvailability : undefined,
      customInstructions: orNone(g.customInstructions),
      timezone: orNone(g.timezone),
    },
    calendly: {
      enabled: c.enabled,
      connectionMode: c.connectionMode,
      bookingUrl: c.connectionMode === "url" ? orNone(c.bookingUrl) : undefined,
      apiKey: c.connectionMode === "api" ? orNone(c.apiKey) : undefined,
      webhookUrl: c.connectionMode === "api" ? orNone(c.webhookUrl) : undefined,
      eventTypes: orNone(c.eventTypes),
      customInstructions: orNone(c.customInstructions),
    },
    mail: {
      enabled: m.enabled,
      connectionMode: m.connectionMode,
      notificationEmail:
        m.connectionMode === "direct" ? orNone(m.notificationEmail) : undefined,
      webhookUrl:
        m.connectionMode === "webhook" ? orNone(m.webhookUrl) : undefined,
      customInstructions: orNone(m.customInstructions),
    },
    customWebhook: {
      enabled: w.enabled,
      name: orNone(w.name),
      url: orNone(w.url),
      method: w.method,
      authHeader: orNone(w.authHeader),
      description: orNone(w.description),
    },
  };
}

/** Which tools are on and have what they need to work. */
function readyTools({
  googleCalendar: g,
  calendly: c,
  mail: m,
  customWebhook: w,
}: Tools) {
  return {
    googleCalendar:
      g.enabled &&
      Boolean(
        g.connectionMode === "url" ? g.bookingUrl : g.apiKey || g.calendarId,
      ),
    calendly:
      c.enabled &&
      Boolean(
        c.connectionMode === "url" ? c.bookingUrl : c.apiKey || c.webhookUrl,
      ),
    mail:
      m.enabled &&
      Boolean(
        m.connectionMode === "direct" ? m.notificationEmail : m.webhookUrl,
      ),
    customWebhook: w.enabled && Boolean(w.url),
  };
}

export function AgentTools({
  onGoToPlayground,
}: {
  onGoToPlayground: () => void;
}) {
  const { accountRole } = useAuth();
  const canEdit = accountRole ? canEditSettings(accountRole) : false;
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [configured, setConfigured] = useState(false);
  const [tools, setTools] = useState<Tools>(EMPTY);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/ai/config");
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Couldn't load the agent's tools.");
        return;
      }
      setConfigured(Boolean(data.configured));
      setTools(fromServer(data.tools_config));
    } catch {
      toast.error("Couldn't load the agent's tools. Check your connection.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
     
    void load();
  }, [load]);

  function set<K extends keyof Tools>(tool: K, patch: Partial<Tools[K]>) {
    setTools((all) => ({ ...all, [tool]: { ...all[tool], ...patch } }));
  }

  async function save() {
    if (!canEdit) return;
    setSaving(true);
    try {
      const res = await fetch("/api/ai/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tools_config: toServer(tools) }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Couldn't save the tools.");
        return;
      }
      toast.success("Tools saved.");
      void load();
    } catch {
      toast.error("Couldn't save the tools. Check your connection.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="grid gap-4 lg:grid-cols-2" role="status">
        <span className="sr-only">Loading tools</span>
        {[0, 1, 2, 3].map((n) => (
          <div className="h-56 animate-pulse rounded-2xl bg-card" key={n} />
        ))}
      </div>
    );
  }

  const { googleCalendar: g, calendly: c, mail: m, customWebhook: w } = tools;
  const ready = readyTools(tools);
  const count = Object.values(ready).filter(Boolean).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-xl">
            {count === 0
              ? "No tools connected yet"
              : `${count} ${count === 1 ? "tool" : "tools"} connected`}
          </h2>
          <p className="mt-1 max-w-[62ch] text-sm text-muted-foreground">
            Let the agent share a booking link, check free slots, call your own
            system or pass a request to your email.
          </p>
        </div>
        <div className="flex gap-2">
          <Button onClick={onGoToPlayground} variant="outline">
            Try in Playground
          </Button>
          {canEdit && (
            <Button disabled={saving} onClick={save}>
              {saving && <Loader2 className="size-4 animate-spin" />}
              Save tools
            </Button>
          )}
        </div>
      </div>

      {!configured && (
        <p className="rounded-xl bg-waiting-soft px-4 py-3 text-sm text-waiting">
          Add your AI provider key in Setup first. The agent can&apos;t use
          these tools without it.
        </p>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Tool
          canEdit={canEdit}
          description="Share an appointment page, or check free slots in a calendar."
          enabled={g.enabled}
          onToggle={(enabled) => set("googleCalendar", { enabled })}
          ready={ready.googleCalendar}
          title="Google Calendar"
        >
          <Segments
            disabled={!canEdit}
            label="How to connect Google Calendar"
            onChange={(connectionMode) =>
              set("googleCalendar", { connectionMode })
            }
            options={[
              { value: "url", label: "Booking link" },
              { value: "api", label: "Calendar API" },
            ]}
            value={g.connectionMode}
          />
          {g.connectionMode === "url" ? (
            <LinkField
              disabled={!canEdit}
              id="gcal-url"
              label="Appointment page link"
              onChange={(bookingUrl) => set("googleCalendar", { bookingUrl })}
              placeholder="https://calendar.app.google/your-link"
              value={g.bookingUrl}
            />
          ) : (
            <>
              <Field htmlFor="gcal-id" label="Calendar ID or email">
                <Input
                  disabled={!canEdit}
                  id="gcal-id"
                  onChange={(e) =>
                    set("googleCalendar", { calendarId: e.target.value })
                  }
                  placeholder="primary"
                  value={g.calendarId}
                />
              </Field>
              <Field htmlFor="gcal-key" label="API key or access token">
                <PasswordInput
                  autoComplete="off"
                  disabled={!canEdit}
                  id="gcal-key"
                  noun="key"
                  onChange={(e) =>
                    set("googleCalendar", { apiKey: e.target.value })
                  }
                  value={g.apiKey}
                />
              </Field>
              <ToggleRow
                checked={g.checkAvailability}
                disabled={!canEdit}
                hint="The agent looks for free slots before it offers a time."
                onChange={(checkAvailability) =>
                  set("googleCalendar", { checkAvailability })
                }
                title="Check availability"
              />
            </>
          )}
          <Field htmlFor="gcal-tz" label="Time zone (optional)">
            <Input
              disabled={!canEdit}
              id="gcal-tz"
              onChange={(e) =>
                set("googleCalendar", { timezone: e.target.value })
              }
              placeholder="Asia/Kolkata"
              value={g.timezone}
            />
          </Field>
          <Guidance
            disabled={!canEdit}
            id="gcal-notes"
            onChange={(customInstructions) =>
              set("googleCalendar", { customInstructions })
            }
            placeholder="e.g. Appointments run Monday to Friday, 10 am to 6 pm. Confirm the phone number first."
            value={g.customInstructions}
          />
        </Tool>

        <Tool
          canEdit={canEdit}
          description="Send people to your Calendly page when they ask for a time."
          enabled={c.enabled}
          onToggle={(enabled) => set("calendly", { enabled })}
          ready={ready.calendly}
          title="Calendly"
        >
          <Segments
            disabled={!canEdit}
            label="How to connect Calendly"
            onChange={(connectionMode) => set("calendly", { connectionMode })}
            options={[
              { value: "url", label: "Booking link" },
              { value: "api", label: "API or webhook" },
            ]}
            value={c.connectionMode}
          />
          {c.connectionMode === "url" ? (
            <LinkField
              disabled={!canEdit}
              id="calendly-url"
              label="Calendly link"
              onChange={(bookingUrl) => set("calendly", { bookingUrl })}
              placeholder="https://calendly.com/your-company/30min"
              value={c.bookingUrl}
            />
          ) : (
            <>
              <Field htmlFor="calendly-key" label="Personal access token">
                <PasswordInput
                  autoComplete="off"
                  disabled={!canEdit}
                  id="calendly-key"
                  noun="token"
                  onChange={(e) => set("calendly", { apiKey: e.target.value })}
                  value={c.apiKey}
                />
              </Field>
              <Field htmlFor="calendly-hook" label="Webhook URL (optional)">
                <Input
                  disabled={!canEdit}
                  id="calendly-hook"
                  onChange={(e) =>
                    set("calendly", { webhookUrl: e.target.value })
                  }
                  placeholder="https://example.com/webhooks/calendly"
                  value={c.webhookUrl}
                />
              </Field>
            </>
          )}
          <Field htmlFor="calendly-types" label="Services offered (optional)">
            <Input
              disabled={!canEdit}
              id="calendly-types"
              onChange={(e) => set("calendly", { eventTypes: e.target.value })}
              placeholder="15-minute call, 30-minute consultation"
              value={c.eventTypes}
            />
          </Field>
          <Guidance
            disabled={!canEdit}
            id="calendly-notes"
            onChange={(customInstructions) =>
              set("calendly", { customInstructions })
            }
            placeholder="e.g. Offer Calendly only when someone asks for a demo or an appointment."
            value={c.customInstructions}
          />
        </Tool>

        <Tool
          canEdit={canEdit}
          description="Call your own system, or Make, Zapier or n8n."
          enabled={w.enabled}
          onToggle={(enabled) => set("customWebhook", { enabled })}
          ready={ready.customWebhook}
          title="Custom webhook"
        >
          <Field htmlFor="hook-name" label="Name">
            <Input
              disabled={!canEdit}
              id="hook-name"
              onChange={(e) => set("customWebhook", { name: e.target.value })}
              placeholder="e.g. Stock checker"
              value={w.name}
            />
          </Field>
          <Segments
            disabled={!canEdit}
            label="Request method"
            onChange={(method) => set("customWebhook", { method })}
            options={[
              { value: "POST", label: "POST" },
              { value: "GET", label: "GET" },
            ]}
            value={w.method}
          />
          <Field htmlFor="hook-url" label="URL">
            <Input
              disabled={!canEdit}
              id="hook-url"
              onChange={(e) => set("customWebhook", { url: e.target.value })}
              placeholder="https://example.com/v1/availability"
              value={w.url}
            />
          </Field>
          <Field htmlFor="hook-auth" label="Authorization header (optional)">
            <PasswordInput
              autoComplete="off"
              disabled={!canEdit}
              id="hook-auth"
              noun="header"
              onChange={(e) =>
                set("customWebhook", { authHeader: e.target.value })
              }
              value={w.authHeader}
            />
          </Field>
          <Guidance
            disabled={!canEdit}
            id="hook-notes"
            label="When to use it"
            onChange={(description) => set("customWebhook", { description })}
            placeholder="e.g. When someone asks if an item is in stock, send the item name."
            value={w.description}
          />
        </Tool>

        <Tool
          canEdit={canEdit}
          description="Point people to an email address for requests the agent shouldn't handle."
          enabled={m.enabled}
          onToggle={(enabled) => set("mail", { enabled })}
          ready={ready.mail}
          title="Email handover"
        >
          <Segments
            disabled={!canEdit}
            label="How to pass on email requests"
            onChange={(connectionMode) => set("mail", { connectionMode })}
            options={[
              { value: "direct", label: "Email address" },
              { value: "webhook", label: "Webhook" },
            ]}
            value={m.connectionMode}
          />
          {m.connectionMode === "direct" ? (
            <Field htmlFor="mail-address" label="Email address">
              <Input
                disabled={!canEdit}
                id="mail-address"
                onChange={(e) =>
                  set("mail", { notificationEmail: e.target.value })
                }
                placeholder="support@example.com"
                type="email"
                value={m.notificationEmail}
              />
            </Field>
          ) : (
            <Field htmlFor="mail-hook" label="Webhook URL">
              <Input
                disabled={!canEdit}
                id="mail-hook"
                onChange={(e) => set("mail", { webhookUrl: e.target.value })}
                placeholder="https://example.com/mail-webhook"
                value={m.webhookUrl}
              />
            </Field>
          )}
          <Guidance
            disabled={!canEdit}
            id="mail-notes"
            onChange={(customInstructions) =>
              set("mail", { customInstructions })
            }
            placeholder="e.g. For bulk orders, ask people to email us their contact details."
            value={m.customInstructions}
          />
        </Tool>
      </div>
    </div>
  );
}

function Tool({
  title,
  description,
  enabled,
  ready,
  canEdit,
  onToggle,
  children,
}: {
  title: string;
  description: string;
  enabled: boolean;
  ready: boolean;
  canEdit: boolean;
  onToggle: (enabled: boolean) => void;
  children: ReactNode;
}) {
  return (
    <Panel>
      <header className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg leading-6 font-medium">{title}</h3>
            {enabled && (
              <StatusTag tone={ready ? "good" : "wait"}>
                {ready ? "Connected" : "Needs details"}
              </StatusTag>
            )}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        </div>
        <Switch
          aria-label={`Use ${title}`}
          checked={enabled}
          disabled={!canEdit}
          onCheckedChange={onToggle}
        />
      </header>
      {enabled && <div className="mt-5 space-y-5">{children}</div>}
    </Panel>
  );
}

function LinkField({
  id,
  label,
  value,
  onChange,
  placeholder,
  disabled,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  disabled: boolean;
}) {
  return (
    <Field
      aside={
        /^https?:\/\//.test(value) ? (
          <a
            className="touch-target relative inline-flex items-center gap-1 text-sm text-primary underline-offset-4 hover:underline"
            href={value}
            rel="noreferrer"
            target="_blank"
          >
            <ExternalLink className="size-4" />
            Open
          </a>
        ) : null
      }
      htmlFor={id}
      label={label}
    >
      <Input
        disabled={disabled}
        id={id}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        type="url"
        value={value}
      />
    </Field>
  );
}

function Guidance({
  id,
  label = "Notes for the agent (optional)",
  value,
  onChange,
  placeholder,
  disabled,
}: {
  id: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  disabled: boolean;
}) {
  return (
    <Field htmlFor={id} label={label}>
      <Textarea
        disabled={disabled}
        id={id}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        rows={2}
        value={value}
      />
    </Field>
  );
}
