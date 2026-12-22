"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  Zap,
  Plus,
  MoreVertical,
  Copy,
  Pencil,
  Trash2,
  FileText,
  MessageCircle,
  Clock,
  Users,
  PhoneCall,
  Loader2,
} from "@/components/icons"

import { createClient } from "@/lib/supabase/client"
import { useCan } from "@/hooks/use-can"
import { useTranslations } from "next-intl"
import type { Automation } from "@/types"
import { Button } from "@/components/ui/button"
import { GatedButton } from "@/components/ui/gated-button"
import { Switch } from "@/components/ui/switch"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { AUTOMATION_TEMPLATES, type TemplateSlug } from "@/lib/automations/templates"
import { triggerMeta, formatRelative } from "@/lib/automations/trigger-meta"
import { EmptyNote, PageHeader, Panel } from "@/components/ui/panel"

const TEMPLATE_ORDER: TemplateSlug[] = [
  "welcome_message",
  "out_of_office",
  "lead_qualifier",
  "follow_up_reminder",
]

const TEMPLATE_ICON: Record<TemplateSlug, typeof Zap> = {
  welcome_message: MessageCircle,
  out_of_office: Clock,
  lead_qualifier: Users,
  follow_up_reminder: PhoneCall,
}

export default function AutomationsPage() {
  const router = useRouter()
  const canCreate = useCan("send-messages")
  const t = useTranslations("Automations.list")
  const [automations, setAutomations] = useState<Automation[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Automation | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [addingStarters, setAddingStarters] = useState(false)

  async function load() {
    try {
      const supabase = createClient()
      const { data, error: fetchErr } = await supabase
        .from("automations")
        .select("*")
        .order("created_at", { ascending: false })
      if (fetchErr) throw fetchErr
      setAutomations((data ?? []) as Automation[])
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load automations")
    }
  }

  useEffect(() => {
    load()
  }, [])

  async function toggleActive(a: Automation, next: boolean) {
    // Optimistic flip so the switch feels instant.
    setAutomations((prev) =>
      prev?.map((x) => (x.id === a.id ? { ...x, is_active: next } : x)) ?? prev,
    )
    const res = await fetch(`/api/automations/${a.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ is_active: next }),
    })
    if (!res.ok) {
      // Roll back on error.
      setAutomations((prev) =>
        prev?.map((x) => (x.id === a.id ? { ...x, is_active: !next } : x)) ?? prev,
      )
      const body = await res.json().catch(() => ({}))
      toast.error(body?.error ?? t("toasts.updateError"))
      return
    }
    toast.success(next ? t("toasts.activated") : t("toasts.paused"))
  }

  async function duplicate(a: Automation) {
    const res = await fetch(`/api/automations/${a.id}/duplicate`, { method: "POST" })
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      toast.error(body?.error ?? t("toasts.duplicateError"))
      return
    }
    toast.success(t("toasts.duplicated"))
    load()
  }

  async function confirmDelete() {
    if (!pendingDelete) return
    setDeleting(true)
    const res = await fetch(`/api/automations/${pendingDelete.id}`, { method: "DELETE" })
    setDeleting(false)
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      toast.error(body?.error ?? t("toasts.deleteError"))
      return
    }
    toast.success(t("toasts.deleted"))
    setPendingDelete(null)
    load()
  }

  async function startFromTemplate(slug: TemplateSlug) {
    router.push(`/automations/new?template=${slug}`)
  }

  // Adds the four starters already switched on, as the previous build did.
  async function addStarters() {
    setAddingStarters(true)
    try {
      for (const template of TEMPLATE_ORDER) {
        await fetch("/api/automations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ template, is_active: true }),
        })
      }
      toast.success(t("startersAdded"))
      await load()
    } catch {
      toast.error(t("startersError"))
    } finally {
      setAddingStarters(false)
    }
  }

  if (error) {
    return (
      <div className="space-y-6">
        <PageHeader title={t("title")} description={t("subtitle")} />
        <Panel>
          <EmptyNote
            title={t("loadError")}
            hint={error}
            action={
              <Button variant="outline" onClick={() => window.location.reload()}>
                {t("retry")}
              </Button>
            }
          />
        </Panel>
      </div>
    )
  }

  if (automations === null) {
    return (
      <div className="space-y-6" aria-busy="true">
        <PageHeader title={t("title")} description={t("subtitle")} />
        <div className="h-64 animate-pulse rounded-2xl bg-card" />
      </div>
    )
  }

  const showTemplates = automations.length < 4

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("title")}
        description={t("subtitle")}
        actions={
          <GatedButton
            canAct={canCreate}
            gateReason="create automations"
            onClick={() => router.push("/automations/new")}
          >
            <Plus className="size-4.5" />
            {t("create")}
          </GatedButton>
        }
      />

      {automations.length === 0 ? (
        <Panel>
          <EmptyNote className="py-2" title={t("emptyTitle")} hint={t("emptyDesc")} />
        </Panel>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl bg-card">
          {automations.map((a) => (
            <AutomationRow
              key={a.id}
              automation={a}
              onToggle={(next) => toggleActive(a, next)}
              onEdit={() => router.push(`/automations/${a.id}/edit`)}
              onDuplicate={() => duplicate(a)}
              onLogs={() => router.push(`/automations/${a.id}/logs`)}
              onDelete={() => setPendingDelete(a)}
              t={t}
            />
          ))}
        </ul>
      )}

      {showTemplates && (
        <section className="pt-2">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-lg leading-6 font-medium">{t("templatesTitle")}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{t("startersHint")}</p>
            </div>
            <GatedButton
              variant="outline"
              canAct={canCreate}
              gateReason="create automations"
              onClick={addStarters}
              disabled={addingStarters}
            >
              {addingStarters && <Loader2 className="size-4.5 animate-spin" />}
              {addingStarters ? t("addingStarters") : t("addStarters")}
            </GatedButton>
          </div>
          <ul className="mt-4 grid grid-cols-1 gap-x-8 border-t border-border md:grid-cols-2">
            {TEMPLATE_ORDER.map((slug) => {
              const template = AUTOMATION_TEMPLATES[slug]
              const Icon = TEMPLATE_ICON[slug]
              return (
                <li key={slug} className="border-b border-border">
                  <button
                    type="button"
                    onClick={() => startFromTemplate(slug)}
                    className="group flex w-full items-start gap-3 rounded-lg py-4 text-left"
                  >
                    <Icon className="mt-0.5 size-5 shrink-0 text-primary" />
                    <span className="min-w-0">
                      <span className="block font-medium underline-offset-4 group-hover:underline">
                        {template.name}
                      </span>
                      <span className="mt-0.5 block text-sm text-muted-foreground">
                        {template.description}
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <Dialog open={!!pendingDelete} onOpenChange={(v) => !v && setPendingDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("deleteTitle")}</DialogTitle>
            <DialogDescription>
              {t("deleteDesc", { name: pendingDelete?.name ?? "" })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => setPendingDelete(null)}
              disabled={deleting}
            >
              {t("cancel")}
            </Button>
            <Button
              variant="destructive"
              onClick={confirmDelete}
              disabled={deleting}
            >
              {deleting ? <Loader2 className="size-4.5 animate-spin" /> : <Trash2 className="size-4.5" />}
              {t("delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function AutomationRow({
  automation,
  onToggle,
  onEdit,
  onDuplicate,
  onLogs,
  onDelete,
  t,
}: {
  automation: Automation
  onToggle: (next: boolean) => void
  onEdit: () => void
  onDuplicate: () => void
  onLogs: () => void
  onDelete: () => void
  t: ReturnType<typeof useTranslations>
}) {
  const meta = triggerMeta(automation.trigger_type)
  return (
    <li className="flex items-center gap-4 py-4 pr-3 pl-5 transition-colors duration-150 hover:bg-card-2 sm:pl-6">
        <button
          type="button"
          onClick={onEdit}
          className="min-w-0 flex-1 rounded-lg text-left"
        >
          <span className="block truncate font-medium">{automation.name}</span>
          <span className="mt-0.5 block truncate text-sm text-muted-foreground">
            {automation.description || meta.label}
          </span>
        </button>

        <span className="hidden w-56 shrink-0 text-sm text-muted-foreground lg:block">
          {automation.description ? meta.label : null}
        </span>

        <span className="hidden w-32 shrink-0 text-sm sm:block">
          <span className="block tabular-nums">
            {automation.execution_count === 1
              ? t("runs", { count: automation.execution_count })
              : t("runsPlural", { count: automation.execution_count })}
          </span>
          <span className="block text-muted-foreground">
            {automation.last_executed_at
              ? t("lastRun", { time: formatRelative(automation.last_executed_at) })
              : t("neverRun")}
          </span>
        </span>

        <div className="flex shrink-0 items-center gap-2">
          <span className="hidden w-6 text-right text-sm text-muted-foreground sm:block" aria-hidden>
            {automation.is_active ? t("on") : t("off")}
          </span>
          <Switch
            checked={automation.is_active}
            onCheckedChange={(v) => onToggle(!!v)}
            aria-label={`${automation.is_active ? t("deactivate") : t("activate")} ${automation.name}`}
          />

          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={t("menu", { name: automation.name })}
              className="inline-flex touch-target relative size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground data-[popup-open]:bg-muted"
            >
              <MoreVertical className="size-5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={onEdit}>
                <Pencil className="size-4.5" />
                {t("edit")}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onDuplicate}>
                <Copy className="size-4.5" />
                {t("duplicate")}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onLogs}>
                <FileText className="size-4.5" />
                {t("viewLogs")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onClick={onDelete}>
                <Trash2 className="size-4.5" />
                {t("delete")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
    </li>
  )
}
