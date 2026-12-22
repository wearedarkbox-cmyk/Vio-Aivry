"use client";

/**
 * Editor toolbar: name, description, status and the save and activate
 * actions. It sits above both views (canvas and list) and reads all of
 * its state from the editor context.
 */

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  ArrowLeft,
  History,
  Loader2,
  MoreHorizontal,
  PauseCircle,
  PlayCircle,
  Trash2,
} from "@/components/icons";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { StatusTag } from "@/components/ui/tag-chip";
import { useFlowEditor } from "./flow-editor-state";

export function EditorHeader() {
  const router = useRouter();
  const t = useTranslations("Flows.header");
  const {
    flow,
    state,
    setState,
    dirty,
    saving,
    activating,
    canActivate,
    save,
    setStatus,
    deleteFlow,
  } = useFlowEditor();
  const active = state.status === "active";

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-3 px-4 pt-3 sm:px-6 lg:px-8">
      <h1 className="sr-only">{state.name}</h1>
      <button
        aria-label={t("back")}
        className="grid size-10 shrink-0 place-items-center rounded-xl text-muted-foreground transition-colors duration-150 hover:bg-secondary hover:text-foreground"
        onClick={() => router.push("/flows")}
        type="button"
      >
        <ArrowLeft className="size-5" />
      </button>
      <div className="min-w-0 flex-1 basis-60">
        <div className="flex min-w-0 items-center gap-2">
          <input
            aria-label={t("name")}
            className="-ml-2 min-w-0 flex-1 rounded-lg bg-transparent px-2 py-0.5 text-xl transition-colors duration-150 [field-sizing:content] hover:bg-secondary focus:bg-card sm:max-w-md sm:flex-none"
            onChange={(e) => setState((s) => ({ ...s, name: e.target.value }))}
            placeholder={t("name")}
            spellCheck={false}
            value={state.name}
          />
          <StatusTag tone={active ? "good" : "neutral"}>
            {t(`status.${state.status}`)}
          </StatusTag>
        </div>
        <input
          aria-label={t("description")}
          className="-ml-2 w-full max-w-[70ch] truncate rounded-lg bg-transparent px-2 py-0.5 text-sm text-muted-foreground transition-colors duration-150 placeholder:text-muted-foreground hover:bg-secondary focus:bg-card focus:text-foreground"
          onChange={(e) =>
            setState((s) => ({ ...s, description: e.target.value }))
          }
          placeholder={t("descriptionPlaceholder")}
          value={state.description}
        />
      </div>

      <div className="ml-auto flex items-center gap-2">
        <span aria-live="polite" className="mr-1 text-sm text-muted-foreground">
          {dirty ? t("unsaved") : null}
        </span>
        {active ? (
          <Button
            disabled={activating}
            onClick={() => void setStatus("draft")}
            variant="outline"
          >
            {activating ? (
              <Loader2 className="animate-spin" />
            ) : (
              <PauseCircle />
            )}
            {t("pause")}
          </Button>
        ) : (
          <Button
            disabled={activating || !canActivate}
            onClick={() => void setStatus("active")}
            title={canActivate ? undefined : t("fixFirst")}
            variant="outline"
          >
            {activating ? <Loader2 className="animate-spin" /> : <PlayCircle />}
            {t("activate")}
          </Button>
        )}
        <Button disabled={saving} onClick={() => void save()}>
          {saving ? <Loader2 className="animate-spin" /> : null}
          {t("save")}
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={t("more")}
            className="touch-target relative grid size-9 place-items-center rounded-lg text-muted-foreground transition-colors duration-150 hover:bg-secondary hover:text-foreground"
          >
            <MoreHorizontal className="size-5" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuItem
              onClick={() => router.push(`/flows/${flow.id}/runs`)}
            >
              <History className="size-4.5" />
              {t("runs", { count: flow.execution_count })}
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => void deleteFlow()}
              variant="destructive"
            >
              <Trash2 className="size-4.5" />
              {t("delete")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
