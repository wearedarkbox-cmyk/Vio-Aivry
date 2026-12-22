"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import {
  ChoiceGrid,
  Field,
  PickList,
  Segments,
  ToggleRow,
} from "@/components/agents/fields";
import { PasswordInput } from "@/components/auth/password-input";
import { CheckCircle2, Loader2, RefreshCw, Trash2 } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Panel, PanelHeader } from "@/components/ui/panel";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/use-auth";
import { fetchAccountMembers, memberLabel } from "@/lib/account/members";
import {
  DEFAULT_BASE_URL,
  DEFAULT_MODEL,
  EMOJI_STYLES,
  KEY_PLACEHOLDER,
  LANGUAGE_MODES,
  LATENCY_MODES,
  PERSONAS,
  PRESET_MODELS,
  PROVIDER_GROUPS,
  RESPONSE_LENGTHS,
  TEMPERATURES,
} from "@/lib/ai/providers";
import { canEditSettings } from "@/lib/auth/roles";
import type { AccountMember } from "@/types";

import { AiKnowledgeCard } from "./ai-knowledge";
import { SettingsPanelHead } from "./settings-panel-head";

const MASKED_KEY = "••••••••••••••••";
/** Selects can't hold an empty value, so these stand in for one. */
const HANDOFF_QUEUE = "__queue__";
const CUSTOM_MODEL = "__custom_model__";

interface ModelOption {
  id: string;
  name?: string;
}

const presetModels = (provider: string): ModelOption[] =>
  (PRESET_MODELS[provider] ?? []).map((id) => ({ id, name: id }));

export function AiConfig() {
  const { accountId, accountRole, profileLoading } = useAuth();
  const canEdit = accountRole ? canEditSettings(accountRole) : false;
  const t = useTranslations("Settings.aiConfig");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [configured, setConfigured] = useState(false);

  const [provider, setProvider] = useState("openai");
  const [model, setModel] = useState(DEFAULT_MODEL.openai);
  const [models, setModels] = useState<ModelOption[]>([]);
  const [modelSource, setModelSource] = useState<"live" | "preset" | null>(
    null,
  );
  const [loadingModels, setLoadingModels] = useState(false);
  const [typingModel, setTypingModel] = useState(false);
  const [baseUrl, setBaseUrl] = useState("");
  const [showBaseUrl, setShowBaseUrl] = useState(false);

  const [apiKey, setApiKey] = useState("");
  const [keyEdited, setKeyEdited] = useState(false);
  const [hasStoredKey, setHasStoredKey] = useState(false);
  const [embeddingsKey, setEmbeddingsKey] = useState("");
  const [embeddingsKeyEdited, setEmbeddingsKeyEdited] = useState(false);
  const [hasStoredEmbeddingsKey, setHasStoredEmbeddingsKey] = useState(false);

  const [systemPrompt, setSystemPrompt] = useState("");
  const [isActive, setIsActive] = useState(false);
  const [autoReplyEnabled, setAutoReplyEnabled] = useState(false);
  // Not shown on this screen, but the server expects it back on every save.
  const [maxPerConversation, setMaxPerConversation] = useState(20);
  const [handoffAgentId, setHandoffAgentId] = useState("");
  const [members, setMembers] = useState<AccountMember[]>([]);

  const [persona, setPersona] = useState("human_empathetic");
  const [customTone, setCustomTone] = useState("");
  const [customExpressions, setCustomExpressions] = useState("");
  const [responseLength, setResponseLength] = useState("balanced");
  const [temperature, setTemperature] = useState(0.7);
  const [languageMode, setLanguageMode] = useState("match_customer");
  const [empathyAwareness, setEmpathyAwareness] = useState(true);
  const [emojiStyle, setEmojiStyle] = useState("natural");
  const [humanFillers, setHumanFillers] = useState(true);
  const [latencyMode, setLatencyMode] = useState("natural_human");
  const [latencySeconds, setLatencySeconds] = useState(5);

  // Keyed on the account so switching accounts loads the right settings.
  const loadedAccountIdRef = useRef<string | null>(null);

  const loadModels = useCallback(
    async (forProvider: string, key?: string, url?: string) => {
      setLoadingModels(true);
      try {
        const res = await fetch("/api/ai/models", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            provider: forProvider,
            api_key: key,
            base_url: url?.trim() || undefined,
          }),
        });
        const data = await res.json();
        if (res.ok && Array.isArray(data.models) && data.models.length > 0) {
          setModels(data.models);
          setModelSource(data.source === "live" ? "live" : "preset");
        } else {
          setModels(presetModels(forProvider));
          setModelSource("preset");
        }
      } catch {
        setModels(presetModels(forProvider));
        setModelSource("preset");
      } finally {
        setLoadingModels(false);
      }
    },
    [],
  );

  const fetchConfig = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/ai/config");
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? t("loadFailed"));
        return;
      }
      if (!data.configured) {
        setModels(presetModels("openai"));
        return;
      }
      setConfigured(true);
      setProvider(data.provider);
      setModel(data.model);
      setBaseUrl(data.base_url ?? "");
      if (data.base_url) setShowBaseUrl(true);
      setSystemPrompt(data.system_prompt ?? "");
      setIsActive(data.is_active);
      setAutoReplyEnabled(data.auto_reply_enabled);
      setMaxPerConversation(
        data.auto_reply_max_per_conversation
          ? Math.min(20, Math.max(1, data.auto_reply_max_per_conversation))
          : 20,
      );
      setHandoffAgentId(data.handoff_agent_id ?? "");
      setHasStoredKey(Boolean(data.has_key));
      setApiKey(data.has_key ? MASKED_KEY : "");
      setKeyEdited(false);
      setHasStoredEmbeddingsKey(Boolean(data.has_embeddings_key));
      setEmbeddingsKey(data.has_embeddings_key ? MASKED_KEY : "");
      setEmbeddingsKeyEdited(false);

      const f = data.fluency_config ?? {};
      setPersona(f.persona || "human_empathetic");
      setCustomTone(f.customTone || "");
      setCustomExpressions(f.customExpressions || "");
      setResponseLength(f.responseLength || "balanced");
      setTemperature(typeof f.temperature === "number" ? f.temperature : 0.7);
      setLanguageMode(f.languageMode || "match_customer");
      setEmpathyAwareness(f.empathyAwareness !== false);
      setEmojiStyle(f.emojiStyle || "natural");
      setHumanFillers(f.humanFillers !== false);
      setLatencyMode(f.latencyMode || "natural_human");
      setLatencySeconds(
        typeof f.latencySeconds === "number" ? f.latencySeconds : 5,
      );
      void loadModels(data.provider, undefined, data.base_url ?? "");
    } catch {
      toast.error(t("loadFailed"));
    } finally {
      setLoading(false);
    }
  }, [loadModels, t]);

  useEffect(() => {
    if (!accountId || loadedAccountIdRef.current === accountId) return;
    loadedAccountIdRef.current = accountId;
    void fetchConfig();
    void fetchAccountMembers().then(setMembers);
  }, [accountId, fetchConfig]);

  /** undefined means "keep the saved key". */
  const keyPayload = () => (keyEdited ? apiKey.trim() : undefined);

  const changeProvider = (next: string) => {
    setProvider(next);
    setModel(DEFAULT_MODEL[next] ?? "");
    setTypingModel(false);
    let url = baseUrl;
    if (next === "ollama") url = DEFAULT_BASE_URL.ollama;
    else if (next === "custom") url = baseUrl || DEFAULT_BASE_URL.custom;
    setBaseUrl(url);
    void loadModels(next, keyPayload(), url);
  };

  const handleTest = async () => {
    setTesting(true);
    try {
      const res = await fetch("/api/ai/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          model: model.trim(),
          base_url: baseUrl.trim() || undefined,
          api_key: keyPayload(),
        }),
      });
      const data = await res.json();
      if (res.ok) {
        toast.success(t("testSuccess"));
        void loadModels(provider, keyPayload(), baseUrl);
      } else toast.error(data.error ?? t("testRejected"));
    } catch {
      toast.error(t("testNetworkError"));
    } finally {
      setTesting(false);
    }
  };

  const ownServer = provider === "ollama" || provider === "custom";

  const handleSave = async () => {
    if (!model.trim()) {
      toast.error(t("missingModel"));
      return;
    }
    if (!configured && !keyEdited && !ownServer) {
      toast.error(t("missingApiKey"));
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/ai/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          model: model.trim(),
          base_url: baseUrl.trim() || null,
          api_key: keyPayload(),
          embeddings_api_key: embeddingsKeyEdited
            ? embeddingsKey.trim() || null
            : undefined,
          system_prompt: systemPrompt.trim() || null,
          is_active: isActive,
          auto_reply_enabled: autoReplyEnabled,
          auto_reply_max_per_conversation: maxPerConversation,
          handoff_agent_id: handoffAgentId || null,
          fluency_config: {
            persona,
            customTone: customTone.trim() || undefined,
            customExpressions: customExpressions.trim() || undefined,
            responseLength,
            temperature,
            languageMode,
            empathyAwareness,
            emojiStyle,
            humanFillers,
            latencyMode,
            latencySeconds:
              latencyMode === "custom" ? latencySeconds : undefined,
          },
        }),
      });
      const data = await res.json();
      if (res.ok) {
        toast.success(t("saveSuccess"));
        await fetchConfig();
      } else toast.error(data.error ?? t("saveFailed"));
    } catch {
      toast.error(t("saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    setRemoving(true);
    try {
      const res = await fetch("/api/ai/config", { method: "DELETE" });
      if (res.ok) {
        toast.success(t("removeSuccess"));
        setConfigured(false);
        setHasStoredKey(false);
        setApiKey("");
        setBaseUrl("");
        setKeyEdited(false);
        setIsActive(false);
        setAutoReplyEnabled(false);
        setSystemPrompt("");
        setHandoffAgentId("");
      } else {
        const data = await res.json();
        toast.error(data.error ?? t("removeFailed"));
      }
    } catch {
      toast.error(t("removeFailed"));
    } finally {
      setRemoving(false);
    }
  };

  if (loading || profileLoading) {
    return (
      <div className="space-y-4" role="status">
        <span className="sr-only">{t("loading")}</span>
        <div className="h-64 animate-pulse rounded-2xl bg-card" />
        <div className="h-96 animate-pulse rounded-2xl bg-card" />
      </div>
    );
  }

  const disabled = !canEdit || saving;
  const listed = models.some((m) => m.id === model);
  const typed = typingModel || !listed;

  return (
    <div className="max-w-4xl">
      <SettingsPanelHead title={t("title")} description={t("description")} />

      {!canEdit && (
        <p className="mb-4 rounded-xl bg-muted px-4 py-3 text-sm">
          {t("adminOnlyConfig")}
        </p>
      )}

      <div className="space-y-4">
        <Panel>
          <PanelHeader
            description={t("encryptionNotice")}
            title={t("providerAndKey")}
          />
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <Field htmlFor="ai-provider" label={t("provider")}>
              <PickList
                disabled={disabled}
                groups={PROVIDER_GROUPS}
                id="ai-provider"
                onChange={changeProvider}
                value={provider}
              />
            </Field>

            <Field
              aside={
                <button
                  className="touch-target relative inline-flex items-center gap-1.5 text-sm text-primary underline-offset-4 hover:underline disabled:opacity-60"
                  disabled={disabled || loadingModels}
                  onClick={() =>
                    void loadModels(provider, keyPayload(), baseUrl)
                  }
                  type="button"
                >
                  <RefreshCw
                    className={loadingModels ? "size-4 animate-spin" : "size-4"}
                  />
                  {loadingModels ? t("refreshingModels") : t("refreshModels")}
                </button>
              }
              hint={
                modelSource === "live"
                  ? t("modelsLive", { count: models.length })
                  : modelSource === "preset"
                    ? t("modelsPreset")
                    : undefined
              }
              htmlFor="ai-model-select"
              label={t("model")}
            >
              <PickList
                disabled={disabled}
                id="ai-model-select"
                onChange={(v) => {
                  if (v === CUSTOM_MODEL) setTypingModel(true);
                  else {
                    setTypingModel(false);
                    setModel(v);
                  }
                }}
                options={[
                  ...models.map((m) => ({
                    value: m.id,
                    label: m.name || m.id,
                  })),
                  { value: CUSTOM_MODEL, label: t("typeModel") },
                ]}
                value={typed ? CUSTOM_MODEL : model}
              />
              {typed && (
                <Input
                  aria-label={t("modelId")}
                  disabled={disabled}
                  id="ai-model"
                  onChange={(e) => setModel(e.target.value)}
                  placeholder={DEFAULT_MODEL[provider]}
                  value={model}
                />
              )}
            </Field>

            {ownServer || showBaseUrl ? (
              <Field
                aside={
                  ownServer ? null : (
                    <button
                      className="touch-target relative text-sm text-muted-foreground underline-offset-4 hover:underline"
                      onClick={() => setShowBaseUrl(false)}
                      type="button"
                    >
                      {t("hideBaseUrl")}
                    </button>
                  )
                }
                className="sm:col-span-2"
                htmlFor="ai-base-url"
                label={t("baseUrl")}
              >
                <Input
                  disabled={disabled}
                  id="ai-base-url"
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder={DEFAULT_BASE_URL[provider]}
                  value={baseUrl}
                />
              </Field>
            ) : (
              <button
                className="touch-target relative justify-self-start text-sm text-primary underline-offset-4 hover:underline sm:col-span-2"
                onClick={() => setShowBaseUrl(true)}
                type="button"
              >
                {t("showBaseUrl")}
              </button>
            )}

            <Field
              className="sm:col-span-2"
              htmlFor="ai-key"
              label={
                <>
                  {t("apiKey")}{" "}
                  {ownServer && (
                    <span className="font-normal text-muted-foreground">
                      {t("keyOptional")}
                    </span>
                  )}
                </>
              }
            >
              <div className="flex flex-wrap gap-2">
                <div className="min-w-0 flex-1 basis-56">
                  <PasswordInput
                    autoComplete="off"
                    disabled={disabled}
                    id="ai-key"
                    noun="key"
                    onChange={(e) => {
                      setApiKey(e.target.value);
                      setKeyEdited(true);
                    }}
                    onFocus={() => {
                      if (!keyEdited && hasStoredKey) {
                        setApiKey("");
                        setKeyEdited(true);
                      }
                    }}
                    placeholder={KEY_PLACEHOLDER[provider]}
                    value={apiKey}
                  />
                </div>
                <Button
                  disabled={disabled || testing}
                  onClick={handleTest}
                  variant="outline"
                >
                  {testing ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="size-4" />
                  )}
                  {t("testKey")}
                </Button>
              </div>
            </Field>

            <Field
              className="sm:col-span-2"
              hint={t("embeddingsHint", {
                sameKeyText: provider === "openai" ? t("sameKeyText") : "",
              })}
              htmlFor="ai-embeddings-key"
              label={
                <>
                  {t("embeddingsKey")}{" "}
                  <span className="font-normal text-muted-foreground">
                    {t("optionalSemanticSearch")}
                  </span>
                </>
              }
            >
              <Input
                autoComplete="off"
                disabled={disabled}
                id="ai-embeddings-key"
                onChange={(e) => {
                  setEmbeddingsKey(e.target.value);
                  setEmbeddingsKeyEdited(true);
                }}
                onFocus={() => {
                  if (!embeddingsKeyEdited && hasStoredEmbeddingsKey) {
                    setEmbeddingsKey("");
                    setEmbeddingsKeyEdited(true);
                  }
                }}
                placeholder="sk-... (OpenAI)"
                type="password"
                value={embeddingsKey}
              />
            </Field>
          </div>
        </Panel>

        <Panel>
          <PanelHeader
            description={t("behaviourDesc")}
            title={t("behaviour")}
          />
          <Field
            className="mt-5"
            htmlFor="ai-prompt"
            label={t("businessContext")}
          >
            <Textarea
              disabled={disabled}
              id="ai-prompt"
              onChange={(e) => setSystemPrompt(e.target.value)}
              placeholder={t("promptPlaceholder")}
              rows={5}
              value={systemPrompt}
            />
          </Field>
          <div className="mt-6 divide-y divide-border">
            <ToggleRow
              checked={isActive}
              disabled={disabled}
              hint={t("enableAssistantDesc")}
              onChange={setIsActive}
              title={t("enableAssistant")}
            />
            <ToggleRow
              checked={autoReplyEnabled}
              disabled={disabled || !isActive}
              hint={t("autoReplyDesc")}
              onChange={setAutoReplyEnabled}
              title={t("autoReply")}
            />
          </div>
          <Field
            className="mt-6 max-w-md"
            hint={t("handoffToDesc")}
            htmlFor="ai-handoff"
            label={t("handoffTo")}
          >
            <PickList
              disabled={disabled || !autoReplyEnabled}
              id="ai-handoff"
              onChange={(v) => setHandoffAgentId(v === HANDOFF_QUEUE ? "" : v)}
              options={[
                { value: HANDOFF_QUEUE, label: t("handoffQueue") },
                ...members.map((m) => ({
                  value: m.user_id,
                  label: memberLabel(m),
                })),
              ]}
              value={handoffAgentId || HANDOFF_QUEUE}
            />
          </Field>
        </Panel>

        <Panel>
          <PanelHeader
            description={t("personaAndFluencyDesc")}
            title={t("personaAndFluency")}
          />
          <ChoiceGrid
            className="mt-5 lg:grid-cols-3"
            disabled={disabled}
            label={t("persona")}
            onChange={setPersona}
            options={PERSONAS}
            value={persona}
          />
          {persona === "custom" && (
            <Field
              className="mt-5"
              htmlFor="ai-custom-tone"
              label={t("customTone")}
            >
              <Textarea
                disabled={disabled}
                id="ai-custom-tone"
                onChange={(e) => setCustomTone(e.target.value)}
                placeholder={t("customTonePlaceholder")}
                rows={3}
                value={customTone}
              />
            </Field>
          )}
          <div className="mt-6 grid gap-5 sm:grid-cols-3">
            <Field htmlFor="ai-language" label={t("languageFluency")}>
              <PickList
                disabled={disabled}
                id="ai-language"
                onChange={setLanguageMode}
                options={LANGUAGE_MODES}
                value={languageMode}
              />
            </Field>
            <Field htmlFor="ai-length" label={t("responseLength")}>
              <PickList
                disabled={disabled}
                id="ai-length"
                onChange={setResponseLength}
                options={RESPONSE_LENGTHS}
                value={responseLength}
              />
            </Field>
            <Field htmlFor="ai-emoji" label={t("emojiStyle")}>
              <PickList
                disabled={disabled}
                id="ai-emoji"
                onChange={setEmojiStyle}
                options={EMOJI_STYLES}
                value={emojiStyle}
              />
            </Field>
          </div>
          <Field
            className="mt-6"
            hint={t("temperatureDesc")}
            label={t("temperature", { value: temperature })}
          >
            <Segments
              disabled={disabled}
              label={t("temperature", { value: temperature })}
              onChange={setTemperature}
              options={TEMPERATURES}
              value={temperature}
            />
          </Field>
          <div className="mt-6 divide-y divide-border">
            <ToggleRow
              checked={humanFillers}
              disabled={disabled}
              hint={t("humanFillersDesc")}
              onChange={setHumanFillers}
              title={t("humanFillers")}
            />
            <ToggleRow
              checked={empathyAwareness}
              disabled={disabled}
              hint={t("empathyAwarenessDesc")}
              onChange={setEmpathyAwareness}
              title={t("empathyAwareness")}
            />
          </div>
          <Field
            className="mt-6"
            htmlFor="ai-custom-expressions"
            label={t("customExpressions")}
          >
            <Textarea
              disabled={disabled}
              id="ai-custom-expressions"
              onChange={(e) => setCustomExpressions(e.target.value)}
              placeholder={t("customExpressionsPlaceholder")}
              rows={2}
              value={customExpressions}
            />
          </Field>
        </Panel>

        <Panel>
          <PanelHeader
            description={t("latencyAndPacingDesc")}
            title={t("latencyAndPacing")}
          />
          <ChoiceGrid
            className="mt-5"
            disabled={disabled}
            label={t("latencyMode")}
            onChange={setLatencyMode}
            options={LATENCY_MODES}
            value={latencyMode}
          />
          {latencyMode === "custom" && (
            <Field
              className="mt-5"
              hint={t("latencySecondsHint")}
              htmlFor="ai-latency-seconds"
              label={t("latencySeconds")}
            >
              <Input
                className="w-24 tabular-nums"
                disabled={disabled}
                id="ai-latency-seconds"
                max={30}
                min={1}
                onChange={(e) =>
                  setLatencySeconds(
                    Math.min(30, Math.max(1, Number(e.target.value) || 1)),
                  )
                }
                type="number"
                value={latencySeconds}
              />
            </Field>
          )}
        </Panel>

        <AiKnowledgeCard
          accountId={accountId}
          canEdit={canEdit}
          hasEmbeddingsKey={
            embeddingsKeyEdited
              ? embeddingsKey.trim().length > 0
              : hasStoredEmbeddingsKey
          }
        />

        <div className="flex items-center justify-between gap-4 pt-2">
          {configured ? (
            <Button
              disabled={!canEdit || removing}
              onClick={handleRemove}
              variant="destructive"
            >
              {removing ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Trash2 className="size-4" />
              )}
              {t("remove")}
            </Button>
          ) : (
            <span />
          )}
          <Button disabled={disabled} onClick={handleSave}>
            {saving && <Loader2 className="size-4 animate-spin" />}
            {t("save")}
          </Button>
        </div>
      </div>
    </div>
  );
}
