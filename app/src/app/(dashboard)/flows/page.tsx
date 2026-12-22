"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  FileText,
  HelpCircle,
  Loader2,
  MessageSquare,
  MoreVertical,
  Pencil,
  Plus,
  Trash2,
  UserPlus,
} from "@/components/icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyNote, PageHeader, Panel } from "@/components/ui/panel";
import { StatusTag, type Tone } from "@/components/ui/tag-chip";

import { useTranslations } from "next-intl";
import { useCan } from "@/hooks/use-can";
import { Button } from "@/components/ui/button";
import { GatedButton } from "@/components/ui/gated-button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * Flows list page.
 *
 * Open to every authenticated user. Flows is in soft-GA — the "Beta"
 * chip in the header is the only remaining signal that the surface
 * is new. The previous per-account beta gate was removed in PR #134.
 */

interface FlowRow {
  id: string;
  name: string;
  description: string | null;
  status: "draft" | "active" | "archived";
  trigger_type: "keyword" | "first_inbound_message" | "manual";
  trigger_config: { keywords?: string[] } | Record<string, unknown>;
  execution_count: number;
  last_executed_at: string | null;
  created_at: string;
  updated_at: string;
}

const STATUS_LABELS = (t: ReturnType<typeof useTranslations>): Record<FlowRow["status"], string> => ({
  draft: t("statusDraft"),
  active: t("statusActive"),
  archived: t("statusArchived"),
});

const STATUS_TONE: Record<FlowRow["status"], Tone> = {
  draft: "neutral",
  active: "good",
  archived: "neutral",
};

interface TemplateSummary {
  slug: string;
  name: string;
  description: string;
  icon: "MessageSquare" | "HelpCircle" | "UserPlus";
  trigger_type: string;
  node_count: number;
}

const TEMPLATE_ICONS = {
  MessageSquare,
  HelpCircle,
  UserPlus,
} as const;

const STARTER_SLUGS = ["welcome_menu", "faq_bot", "lead_capture"];

export default function FlowsPage() {
  const router = useRouter();
  const canCreate = useCan("send-messages");
  const t = useTranslations("Flows.list");
  const [flows, setFlows] = useState<FlowRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [templates, setTemplates] = useState<TemplateSummary[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [flowsRes, tmplRes] = await Promise.all([
          fetch("/api/flows"),
          fetch("/api/flows/templates"),
        ]);
        if (!flowsRes.ok) {
          throw new Error(`Failed to load flows: ${flowsRes.status}`);
        }
        const flowsJson = (await flowsRes.json()) as { flows: FlowRow[] };
        if (!cancelled) setFlows(flowsJson.flows ?? []);
        // Templates endpoint is forward-looking — if it 404s on an
        // older deployment, gracefully fall through.
        if (tmplRes.ok) {
          const tmplJson = (await tmplRes.json()) as {
            templates: TemplateSummary[];
          };
          if (!cancelled) setTemplates(tmplJson.templates ?? []);
        }
      } catch (err) {
        if (!cancelled) {
          console.error(err);
          toast.error(t("loadError"));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleCreate() {
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const res = await fetch("/api/flows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          trigger_type: "keyword",
          trigger_config: { keywords: [] },
        }),
      });
      if (!res.ok) throw new Error(`Create failed: ${res.status}`);
      const json = (await res.json()) as { flow: FlowRow };
      setCreateOpen(false);
      setNewName("");
      router.push(`/flows/${json.flow.id}`);
    } catch (err) {
      console.error(err);
      toast.error(t("createError"));
    } finally {
      setCreating(false);
    }
  }

  async function handleUseTemplate(slug: string) {
    setCreating(true);
    try {
      const res = await fetch("/api/flows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ template_slug: slug }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error ?? `Clone failed: ${res.status}`);
      }
      const json = (await res.json()) as { flow: FlowRow };
      setCreateOpen(false);
      router.push(`/flows/${json.flow.id}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : t("cloneError");
      toast.error(msg);
    } finally {
      setCreating(false);
    }
  }

  async function addStarters() {
    setCreating(true);
    try {
      for (const template_slug of STARTER_SLUGS) {
        await fetch("/api/flows", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ template_slug }),
        });
      }
      toast.success(t("startersAdded"));
      const res = await fetch("/api/flows");
      if (res.ok) {
        const json = (await res.json()) as { flows: FlowRow[] };
        setFlows(json.flows ?? []);
      }
    } catch {
      toast.error(t("startersError"));
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete(flow: FlowRow) {
    const yes = window.confirm(t("deleteConfirm", { name: flow.name }));
    if (!yes) return;
    try {
      const res = await fetch(`/api/flows/${flow.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error(`Delete failed: ${res.status}`);
      setFlows((prev) => prev.filter((f) => f.id !== flow.id));
      toast.success(t("deleteSuccess"));
    } catch (err) {
      console.error(err);
      toast.error(t("deleteError"));
    }
  }

  if (loading) {
    return (
      <div className="space-y-6" aria-busy="true">
        <PageHeader title={t("title")} description={t("description")} />
        <div className="h-64 animate-pulse rounded-2xl bg-card" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={
          <span className="inline-flex items-center gap-3">
            {t("title")}
            <StatusTag>{t("beta")}</StatusTag>
          </span>
        }
        description={t("description")}
        actions={
          <GatedButton
            canAct={canCreate}
            gateReason="create flows"
            onClick={() => setCreateOpen(true)}
          >
            <Plus className="size-4.5" />
            {t("newFlow")}
          </GatedButton>
        }
      />

      {flows.length === 0 ? (
        <Panel>
          <EmptyNote className="py-2" title={t("emptyTitle")} hint={t("emptyDesc")} />
        </Panel>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl bg-card">
          {flows.map((flow) => (
            <FlowItem
              key={flow.id}
              flow={flow}
              onEdit={() => router.push(`/flows/${flow.id}`)}
              onRuns={() => router.push(`/flows/${flow.id}/runs`)}
              onDelete={() => handleDelete(flow)}
              t={t}
            />
          ))}
        </ul>
      )}

      {flows.length < 3 && templates.length > 0 && (
        <section className="pt-2">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="text-lg leading-6 font-medium">{t("startTemplate")}</h2>
            <GatedButton
              variant="outline"
              canAct={canCreate}
              gateReason="create flows"
              onClick={addStarters}
              disabled={creating}
            >
              {creating && <Loader2 className="size-4.5 animate-spin" />}
              {creating ? t("addingStarters") : t("addStarters")}
            </GatedButton>
          </div>
          <TemplateList
            className="mt-4"
            templates={templates}
            disabled={creating || !canCreate}
            onPick={handleUseTemplate}
            t={t}
          />
        </section>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        {/* `sm:max-w-4xl` not `max-w-4xl` — shadcn's DialogContent has
            `sm:max-w-sm` baked into its default classes. Without the
            sm: prefix our override applies at base only and the
            sm-scoped 384px wins at every real desktop breakpoint. */}
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("createTitle")}</DialogTitle>
            <DialogDescription>
              {t("createDesc")}
            </DialogDescription>
          </DialogHeader>

          {templates.length > 0 && (
            <div>
              <p className="text-sm font-medium">{t("startTemplate")}</p>
              <TemplateList
                className="mt-3"
                templates={templates}
                disabled={creating}
                onPick={handleUseTemplate}
                t={t}
              />
            </div>
          )}

          <div className="space-y-2">
            <label className="block text-sm font-medium" htmlFor="new-flow-name">
              {t("startBlank")}
            </label>
            <Input
              id="new-flow-name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={t("placeholderName")}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleCreate();
              }}
            />
          </div>

          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => setCreateOpen(false)}
              disabled={creating}
            >
              {t("cancel")}
            </Button>
            <Button onClick={handleCreate} disabled={!newName.trim() || creating}>
              {creating && <Loader2 className="size-4.5 animate-spin" />}
              {t("createBlank")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TemplateList({
  templates,
  disabled,
  onPick,
  className,
  t,
}: {
  templates: TemplateSummary[];
  disabled: boolean;
  onPick: (slug: string) => void;
  className?: string;
  t: ReturnType<typeof useTranslations>;
}) {
  return (
    <ul className={cn("divide-y divide-border border-y border-border", className)}>
      {templates.map((template) => {
        const Icon = TEMPLATE_ICONS[template.icon] ?? FileText;
        return (
          <li key={template.slug}>
            <button
              type="button"
              onClick={() => onPick(template.slug)}
              disabled={disabled}
              className="group flex w-full items-start gap-3 rounded-lg py-3.5 text-left disabled:opacity-50"
            >
              <Icon className="mt-0.5 size-5 shrink-0 text-primary" />
              <span className="min-w-0 flex-1">
                <span className="block font-medium underline-offset-4 group-hover:underline">
                  {template.name}
                </span>
                <span className="mt-0.5 block text-sm text-muted-foreground">
                  {template.description}
                </span>
              </span>
              <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                {t("nodeCount", { count: template.node_count })}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function FlowItem({
  flow,
  onEdit,
  onRuns,
  onDelete,
  t,
}: {
  flow: FlowRow;
  onEdit: () => void;
  onRuns: () => void;
  onDelete: () => void;
  t: ReturnType<typeof useTranslations>;
}) {
  const triggerSummary = describeTrigger(flow, t);
  return (
    <li className="flex items-center gap-4 py-4 pr-3 pl-5 transition-colors duration-150 hover:bg-card-2 sm:pl-6">
      <button
        type="button"
        onClick={onEdit}
        className="min-w-0 flex-1 rounded-lg text-left"
      >
        <span className="block truncate font-medium">{flow.name}</span>
        <span className="mt-0.5 block truncate text-sm text-muted-foreground">
          {flow.description || triggerSummary}
        </span>
      </button>
      <span className="hidden w-64 shrink-0 truncate text-sm text-muted-foreground lg:block">
        {flow.description ? triggerSummary : null}
      </span>
      <button
        type="button"
        onClick={onRuns}
        className="hidden w-20 shrink-0 rounded text-left text-sm tabular-nums underline-offset-4 hover:underline sm:block"
      >
        {t("runCount", { count: flow.execution_count })}
      </button>
      <span className="flex w-20 shrink-0 justify-end">
        <StatusTag tone={STATUS_TONE[flow.status]}>
          {STATUS_LABELS(t)[flow.status]}
        </StatusTag>
      </span>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={t("menu", { name: flow.name })}
          className="touch-target relative inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground data-[popup-open]:bg-muted"
        >
          <MoreVertical className="size-5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={onEdit}>
            <Pencil className="size-4.5" />
            {t("edit")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={onDelete}>
            <Trash2 className="size-4.5" />
            {t("delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}

function describeTrigger(flow: FlowRow, t: ReturnType<typeof useTranslations>): string {
  if (flow.trigger_type === "keyword") {
    const keywords = Array.isArray(flow.trigger_config.keywords)
      ? (flow.trigger_config.keywords as string[])
      : [];
    if (keywords.length === 0) return t("triggerKeywordNone");
    return t("triggerKeyword", { keywords: keywords.join(", ") });
  }
  if (flow.trigger_type === "first_inbound_message") {
    return t("triggerFirstInbound");
  }
  return t("triggerManual");
}
