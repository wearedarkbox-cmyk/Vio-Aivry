"use client";

import { type FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";

import {
  ChoiceGrid,
  Field,
  PickList,
  ToggleRow,
} from "@/components/agents/fields";
import { PasswordInput } from "@/components/auth/password-input";
import { emailApi } from "@/components/email/email";
import { Copy, Loader2 } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Panel, PanelHeader } from "@/components/ui/panel";
import { Textarea } from "@/components/ui/textarea";

import { SettingsPanelHead } from "./settings-panel-head";

const PROVIDERS = [
  { value: "smtp", label: "SMTP", hint: "Hostinger, cPanel or any mail host" },
  { value: "resend", label: "Resend", hint: "Needs an API key" },
  { value: "sendgrid", label: "SendGrid", hint: "Needs an API key" },
  { value: "postmark", label: "Postmark", hint: "Needs a server token" },
  { value: "gmail", label: "Gmail API", hint: "Needs Google OAuth details" },
];

const AI_PROVIDERS = [
  { value: "gemini", label: "Google Gemini" },
  { value: "openrouter", label: "OpenRouter" },
  { value: "openai", label: "OpenAI" },
  { value: "anthropic", label: "Anthropic" },
  { value: "builtin", label: "Built-in replies (no key)" },
];

const AI_KEY_FIELD: Record<string, string> = {
  gemini: "geminiKey",
  openrouter: "openrouterKey",
  openai: "openaiKey",
  anthropic: "anthropicKey",
};

const DEFAULT_ROUTER_MODEL = "meta-llama/llama-3.3-70b-instruct";
const CUSTOM = "custom";
const ROUTER_MODELS = [
  { value: DEFAULT_ROUTER_MODEL, label: "Llama 3.3 70B" },
  { value: "deepseek/deepseek-chat", label: "DeepSeek V3" },
  { value: "deepseek/deepseek-r1", label: "DeepSeek R1" },
  {
    value: "google/gemini-2.0-flash-exp:free",
    label: "Gemini 2.0 Flash (free)",
  },
  { value: "anthropic/claude-3.5-sonnet", label: "Claude 3.5 Sonnet" },
  { value: "openai/gpt-4o-mini", label: "GPT-4o mini" },
  { value: "mistralai/mistral-large-2407", label: "Mistral Large 2407" },
  { value: CUSTOM, label: "Another model" },
];

const DEFAULT_PROMPT =
  "You are a professional, helpful customer support representative for Vio CRM. Answer the customer email warmly, concisely, and accurately.";

const START = {
  provider: "smtp",
  smtpHost: "",
  smtpPort: "465",
  smtpSecure: true,
  smtpUser: "",
  smtpFrom: "",
  resendFrom: "",
  sendgridFrom: "",
  postmarkFrom: "",
  gmailClientId: "",
  aiEnabled: true,
  aiProvider: "gemini",
  aiModel: DEFAULT_ROUTER_MODEL,
  aiSystemPrompt: DEFAULT_PROMPT,
};
type Config = typeof START;

/** Secrets are only sent when the person types a new one. */
const NO_SECRETS = {
  smtpPass: "",
  resendApiKey: "",
  sendgridApiKey: "",
  postmarkToken: "",
  gmailClientSecret: "",
  gmailRefreshToken: "",
  aiKey: "",
};
type Secrets = typeof NO_SECRETS;

export function MailConnection() {
  const [config, setConfig] = useState<Config>(START);
  const [saved, setSaved] = useState<Record<string, unknown>>({});
  const [secrets, setSecrets] = useState<Secrets>(NO_SECRETS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testTo, setTestTo] = useState("");

  const set = (patch: Partial<Config>) =>
    setConfig((c) => ({ ...c, ...patch }));
  const secret = (patch: Partial<Secrets>) =>
    setSecrets((s) => ({ ...s, ...patch }));

  function fill(raw: Record<string, unknown>) {
    const text = (key: keyof Config, fallback = "") =>
      typeof raw[key] === "string" && raw[key] ? String(raw[key]) : fallback;
    setSaved(raw);
    setConfig({
      provider: text("provider", "smtp"),
      smtpHost: text("smtpHost"),
      smtpPort: String(raw.smtpPort || 465),
      smtpSecure: raw.smtpSecure !== false,
      smtpUser: text("smtpUser"),
      smtpFrom: text("smtpFrom"),
      resendFrom: text("resendFrom"),
      sendgridFrom: text("sendgridFrom"),
      postmarkFrom: text("postmarkFrom"),
      gmailClientId: text("gmailClientId"),
      aiEnabled: raw.aiEnabled !== false,
      aiProvider: text("aiProvider", "gemini"),
      aiModel: text("aiModel", DEFAULT_ROUTER_MODEL),
      aiSystemPrompt: text("aiSystemPrompt", DEFAULT_PROMPT),
    });
  }

  useEffect(() => {
    void emailApi<{ config?: Record<string, unknown> }>(
      "config",
      undefined,
      "Couldn't load your mail settings.",
    ).then((data) => {
      if (data?.config) fill(data.config);
      setLoading(false);
    });
  }, []);

  async function save(e: FormEvent) {
    e.preventDefault();
    const payload: Record<string, unknown> = {
      ...config,
      smtpPort: Number.parseInt(config.smtpPort, 10) || 465,
      aiModel: config.aiModel.trim() || DEFAULT_ROUTER_MODEL,
    };
    const { aiKey, ...keys } = secrets;
    for (const [key, value] of Object.entries(keys))
      if (value) payload[key] = value;
    if (aiKey && AI_KEY_FIELD[config.aiProvider])
      payload[AI_KEY_FIELD[config.aiProvider]] = aiKey;

    setSaving(true);
    const data = await emailApi<{ config?: Record<string, unknown> }>(
      "config",
      payload,
      "Couldn't save your mail settings.",
    );
    setSaving(false);
    if (!data) return;
    if (data.config) fill(data.config);
    setSecrets(NO_SECRETS);
    toast.success("Mail settings saved");
  }

  async function test() {
    setTesting(true);
    const data = await emailApi<{ message?: string }>(
      "test-connection",
      { targetEmail: testTo.trim() },
      "The test email didn't go out. Check the details above.",
    );
    setTesting(false);
    if (data) toast.success(data.message || "Test email sent");
  }

  const webhook =
    typeof window === "undefined"
      ? ""
      : `${window.location.origin}/api/email/webhook/${config.provider === "smtp" ? "generic" : config.provider}`;

  /** Says whether a secret is already stored, without showing it. */
  const stored = (key: string) =>
    saved[key] ? "Saved. Type to replace it" : "";

  const router =
    ROUTER_MODELS.find((m) => m.value === config.aiModel)?.value ?? CUSTOM;

  if (loading)
    return (
      <div className="space-y-4" role="status">
        <span className="sr-only">Loading mail settings</span>
        <div className="h-72 animate-pulse rounded-2xl bg-card" />
        <div className="h-72 animate-pulse rounded-2xl bg-card" />
      </div>
    );

  return (
    <section className="max-w-4xl">
      <SettingsPanelHead
        description="The account that sends your emails, and how the agent answers the ones you receive."
        title="Mail connection"
      />
      <form className="space-y-4" onSubmit={save}>
        <Panel>
          <PanelHeader title="Email service" />
          <ChoiceGrid
            className="mt-4 lg:grid-cols-3"
            label="Email service"
            onChange={(provider) => set({ provider })}
            options={PROVIDERS}
            value={config.provider}
          />
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            {config.provider === "smtp" && (
              <>
                <TextField
                  id="smtp-host"
                  label="SMTP host"
                  onChange={(smtpHost) => set({ smtpHost })}
                  placeholder="smtp.hostinger.com"
                  value={config.smtpHost}
                />
                <Field htmlFor="smtp-port" label="Port">
                  <Input
                    className="w-28"
                    id="smtp-port"
                    inputMode="numeric"
                    onChange={(e) => set({ smtpPort: e.target.value })}
                    value={config.smtpPort}
                  />
                </Field>
                <TextField
                  id="smtp-user"
                  label="Username or email"
                  onChange={(smtpUser) => set({ smtpUser })}
                  value={config.smtpUser}
                />
                <SecretField
                  id="smtp-pass"
                  label="Password"
                  noun="password"
                  onChange={(smtpPass) => secret({ smtpPass })}
                  placeholder={stored("smtpPass")}
                  value={secrets.smtpPass}
                />
                <TextField
                  className="sm:col-span-2"
                  id="smtp-from"
                  label="Send as"
                  onChange={(smtpFrom) => set({ smtpFrom })}
                  placeholder="Your business <hello@example.com>"
                  value={config.smtpFrom}
                />
                <div className="sm:col-span-2">
                  <ToggleRow
                    checked={config.smtpSecure}
                    hint="Port 465 needs this on. Port 587 usually needs it off."
                    onChange={(smtpSecure) => set({ smtpSecure })}
                    title="Use SSL / TLS"
                  />
                </div>
              </>
            )}
            {config.provider === "resend" && (
              <>
                <SecretField
                  id="resend-key"
                  label="Resend API key"
                  onChange={(resendApiKey) => secret({ resendApiKey })}
                  placeholder={stored("resendApiKey")}
                  value={secrets.resendApiKey}
                />
                <TextField
                  id="resend-from"
                  label="Send as (verified domain)"
                  onChange={(resendFrom) => set({ resendFrom })}
                  value={config.resendFrom}
                />
              </>
            )}
            {config.provider === "sendgrid" && (
              <>
                <SecretField
                  id="sendgrid-key"
                  label="SendGrid API key"
                  onChange={(sendgridApiKey) => secret({ sendgridApiKey })}
                  placeholder={stored("sendgridApiKey")}
                  value={secrets.sendgridApiKey}
                />
                <TextField
                  id="sendgrid-from"
                  label="Send as (verified sender)"
                  onChange={(sendgridFrom) => set({ sendgridFrom })}
                  value={config.sendgridFrom}
                />
              </>
            )}
            {config.provider === "postmark" && (
              <>
                <SecretField
                  id="postmark-token"
                  label="Postmark server token"
                  noun="token"
                  onChange={(postmarkToken) => secret({ postmarkToken })}
                  placeholder={stored("postmarkToken")}
                  value={secrets.postmarkToken}
                />
                <TextField
                  id="postmark-from"
                  label="Send as"
                  onChange={(postmarkFrom) => set({ postmarkFrom })}
                  value={config.postmarkFrom}
                />
              </>
            )}
            {config.provider === "gmail" && (
              <>
                <TextField
                  id="gmail-client"
                  label="OAuth client ID"
                  onChange={(gmailClientId) => set({ gmailClientId })}
                  value={config.gmailClientId}
                />
                <SecretField
                  id="gmail-secret"
                  label="OAuth client secret"
                  noun="secret"
                  onChange={(gmailClientSecret) =>
                    secret({ gmailClientSecret })
                  }
                  placeholder={stored("gmailClientSecret")}
                  value={secrets.gmailClientSecret}
                />
                <SecretField
                  className="sm:col-span-2"
                  id="gmail-refresh"
                  label="Refresh token"
                  noun="token"
                  onChange={(gmailRefreshToken) =>
                    secret({ gmailRefreshToken })
                  }
                  placeholder={stored("gmailRefreshToken")}
                  value={secrets.gmailRefreshToken}
                />
              </>
            )}
          </div>
        </Panel>

        <Panel>
          <PanelHeader
            description="Paste this address into your email service so replies reach Vio."
            title="Receiving emails"
          />
          <div className="mt-4 flex gap-2">
            <Input
              aria-label="Incoming email address"
              readOnly
              value={webhook}
            />
            <Button
              aria-label="Copy address"
              className="size-10 shrink-0"
              onClick={() =>
                navigator.clipboard
                  .writeText(webhook)
                  .then(() => toast.success("Address copied"))
                  .catch(() => toast.error("Couldn't copy it"))
              }
              size="icon"
              type="button"
              variant="outline"
            >
              <Copy className="size-4" />
            </Button>
          </div>
        </Panel>

        <Panel>
          <PanelHeader
            description="Answers incoming emails and writes a short summary of each one."
            title="Email agent"
          />
          <div className="mt-3">
            <ToggleRow
              checked={config.aiEnabled}
              onChange={(aiEnabled) => set({ aiEnabled })}
              title="Reply to emails automatically"
            />
          </div>
          <div className="mt-4 grid gap-5 sm:grid-cols-2">
            <Field htmlFor="mail-ai" label="AI provider">
              <PickList
                id="mail-ai"
                onChange={(aiProvider) => {
                  set({ aiProvider });
                  secret({ aiKey: "" });
                }}
                options={AI_PROVIDERS}
                value={config.aiProvider}
              />
            </Field>
            {config.aiProvider !== "builtin" && (
              <SecretField
                id="mail-ai-key"
                label="API key (optional if set on the server)"
                onChange={(aiKey) => secret({ aiKey })}
                placeholder={
                  config.aiProvider === "openrouter" && saved.hasOpenrouterKey
                    ? "Saved. Type to replace it"
                    : ""
                }
                value={secrets.aiKey}
              />
            )}
            {config.aiProvider === "openrouter" && (
              <>
                <Field htmlFor="mail-model" label="Model">
                  <PickList
                    id="mail-model"
                    onChange={(v) => set({ aiModel: v === CUSTOM ? "" : v })}
                    options={ROUTER_MODELS}
                    value={router}
                  />
                </Field>
                {router === CUSTOM && (
                  <TextField
                    id="mail-model-id"
                    label="Model ID"
                    onChange={(aiModel) => set({ aiModel })}
                    placeholder={DEFAULT_ROUTER_MODEL}
                    value={config.aiModel}
                  />
                )}
              </>
            )}
            <Field
              className="sm:col-span-2"
              htmlFor="mail-prompt"
              label="How the agent should write"
            >
              <Textarea
                id="mail-prompt"
                onChange={(e) => set({ aiSystemPrompt: e.target.value })}
                rows={3}
                value={config.aiSystemPrompt}
              />
            </Field>
          </div>
        </Panel>

        <div className="flex flex-wrap items-end justify-between gap-4 pt-2">
          <Field
            className="w-full sm:w-auto"
            hint="Uses the settings you last saved."
            htmlFor="mail-test"
            label="Send a test email to"
          >
            <div className="flex gap-2">
              <Input
                className="min-w-0 flex-1 bg-card sm:w-64"
                id="mail-test"
                onChange={(e) => setTestTo(e.target.value)}
                placeholder="you@example.com"
                type="email"
                value={testTo}
              />
              <Button
                disabled={testing}
                onClick={test}
                type="button"
                variant="outline"
              >
                {testing && <Loader2 className="size-4 animate-spin" />}
                Send test
              </Button>
            </div>
          </Field>
          <Button disabled={saving} type="submit">
            {saving && <Loader2 className="size-4 animate-spin" />}
            Save mail settings
          </Button>
        </div>
      </form>
    </section>
  );
}

interface FieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}

function TextField({
  id,
  label,
  value,
  onChange,
  placeholder,
  className,
}: FieldProps) {
  return (
    <Field className={className} htmlFor={id} label={label}>
      <Input
        autoComplete="off"
        id={id}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        value={value}
      />
    </Field>
  );
}

function SecretField({
  noun = "key",
  id,
  label,
  value,
  onChange,
  placeholder,
  className,
}: FieldProps & { noun?: string }) {
  return (
    <Field className={className} htmlFor={id} label={label}>
      <PasswordInput
        autoComplete="new-password"
        id={id}
        noun={noun}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        value={value}
      />
    </Field>
  );
}
