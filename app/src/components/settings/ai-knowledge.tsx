"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Loader2,
  Plus,
  Trash2,
  Pencil,
  RefreshCw,
  Globe,
  Upload,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Panel, PanelHeader } from "@/components/ui/panel";
import { KNOWLEDGE_STARTERS } from "@/lib/ai/knowledge-starters";
import { useTranslations } from "next-intl";

interface DocSummary {
  id: string;
  title: string;
  updated_at: string;
}

/** Editor target: 'new' when creating, a doc id when editing, null when closed. */
type EditTarget = "new" | string | null;

export function AiKnowledgeCard({
  accountId,
  canEdit,
  hasEmbeddingsKey,
}: {
  accountId: string | null;
  canEdit: boolean;
  hasEmbeddingsKey: boolean;
}) {
  const [docs, setDocs] = useState<DocSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<EditTarget>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);
  const [reindexing, setReindexing] = useState(false);
  const [showUrl, setShowUrl] = useState(false);
  const [url, setUrl] = useState("");
  const [fetchingUrl, setFetchingUrl] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const loadedAccountIdRef = useRef<string | null>(null);
  const t = useTranslations("Settings.aiKnowledge");

  const fetchDocs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/ai/knowledge");
      const data = await res.json();
      if (res.ok) setDocs(data.documents ?? []);
      else toast.error(data.error ?? t("loadFailed"));
    } catch {
      toast.error(t("loadFailed"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!accountId || loadedAccountIdRef.current === accountId) return;
    loadedAccountIdRef.current = accountId;
    void fetchDocs();
  }, [accountId, fetchDocs]);

  const openNew = () => {
    setShowUrl(false);
    setEditing("new");
    setTitle("");
    setContent("");
  };

  const openEdit = async (id: string) => {
    try {
      const res = await fetch(`/api/ai/knowledge/${id}`);
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? t("openFailed"));
        return;
      }
      setEditing(id);
      setTitle(data.title ?? "");
      setContent(data.content ?? "");
    } catch {
      toast.error(t("openFailed"));
    }
  };

  const cancelEdit = () => {
    setEditing(null);
    setTitle("");
    setContent("");
  };

  const save = async () => {
    if (!title.trim() || !content.trim()) {
      toast.error(t("titleContentRequired"));
      return;
    }
    setSaving(true);
    try {
      const isNew = editing === "new";
      const res = await fetch(
        isNew ? "/api/ai/knowledge" : `/api/ai/knowledge/${editing}`,
        {
          method: isNew ? "POST" : "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: title.trim(),
            content: content.trim(),
          }),
        },
      );
      const data = await res.json();
      if (res.ok) {
        // A 200 with `warning` means saved but indexing degraded.
        if (data.warning) toast.warning(data.warning);
        else
          toast.success(isNew ? t("saveSuccessNew") : t("saveSuccessUpdate"));
        cancelEdit();
        await fetchDocs();
      } else {
        toast.error(data.error ?? t("saveFailed"));
      }
    } catch {
      toast.error(t("saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    try {
      const res = await fetch(`/api/ai/knowledge/${id}`, { method: "DELETE" });
      if (res.ok) {
        toast.success(t("removeSuccess"));
        setDocs((d) => d.filter((x) => x.id !== id));
      } else {
        const data = await res.json();
        toast.error(data.error ?? t("removeFailed"));
      }
    } catch {
      toast.error(t("removeFailed"));
    }
  };

  const reindex = async () => {
    setReindexing(true);
    try {
      const res = await fetch("/api/ai/knowledge/reindex", { method: "POST" });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(t("reindexSuccess", { count: data.reindexed }));
      } else {
        toast.error(data.error ?? t("reindexFailed"));
      }
    } catch {
      toast.error(t("reindexFailed"));
    } finally {
      setReindexing(false);
    }
  };

  const importUrl = async () => {
    if (!url.trim()) {
      toast.error(t("urlRequired"));
      return;
    }
    setFetchingUrl(true);
    try {
      const res = await fetch("/api/ai/knowledge/url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.trim() }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setEditing("new");
        setTitle(data.title || `Webpage: ${url}`);
        setContent(data.content || "");
        setShowUrl(false);
        setUrl("");
        toast.success(t("urlLoaded"));
      } else toast.error(data.error ?? t("urlFailed"));
    } catch {
      toast.error(t("urlFailed"));
    } finally {
      setFetchingUrl(false);
    }
  };

  const readFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string" || !reader.result) return;
      setEditing("new");
      setTitle(file.name.replace(/\.[^/.]+$/, ""));
      setContent(reader.result);
      toast.success(t("fileLoaded", { name: file.name }));
    };
    reader.onerror = () => toast.error(t("fileFailed"));
    reader.readAsText(file);
  };

  return (
    <Panel>
      <PanelHeader
        description={t("description", {
          searchType: hasEmbeddingsKey
            ? t("semanticSearchOn")
            : t("keywordSearchOn"),
        })}
        title={t("title")}
      />
      <div className="mt-5 space-y-5">
        {loading ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> {t("loading")}
          </p>
        ) : editing !== null ? (
          <div className="space-y-5">
            {editing === "new" && (
              <div>
                <p className="text-sm text-muted-foreground">
                  {t("startFrom")}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {KNOWLEDGE_STARTERS.map((s) => (
                    <Button
                      key={s.label}
                      onClick={() => {
                        setTitle(s.title);
                        setContent(s.content);
                      }}
                      size="sm"
                      type="button"
                      variant="secondary"
                    >
                      {s.label}
                    </Button>
                  ))}
                </div>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="kb-title">{t("editDocTitle")}</Label>
              <Input
                disabled={saving}
                id="kb-title"
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t("editDocTitlePlaceholder")}
                value={title}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="kb-content">{t("editDocContent")}</Label>
              <Textarea
                className="max-h-96"
                disabled={saving}
                id="kb-content"
                onChange={(e) => setContent(e.target.value)}
                placeholder={t("editDocContentPlaceholder")}
                rows={10}
                value={content}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button disabled={saving} onClick={cancelEdit} variant="ghost">
                {t("cancel")}
              </Button>
              <Button disabled={saving} onClick={save}>
                {saving && <Loader2 className="size-4 animate-spin" />}
                {t("saveDoc")}
              </Button>
            </div>
          </div>
        ) : (
          <>
            {docs.length === 0 && !showUrl && (
              <p className="text-sm text-muted-foreground">{t("noDocs")}</p>
            )}
            {docs.length > 0 && (
              <ul className="divide-y divide-border">
                {docs.map((doc) => (
                  <li
                    className="flex items-center justify-between gap-3 py-2"
                    key={doc.id}
                  >
                    <span className="min-w-0 truncate">{doc.title}</span>
                    {canEdit && (
                      <span className="flex shrink-0 gap-1">
                        <Button
                          aria-label={t("editDoc", { title: doc.title })}
                          onClick={() => void openEdit(doc.id)}
                          size="icon"
                          variant="ghost"
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          aria-label={t("deleteDoc", { title: doc.title })}
                          onClick={() => void remove(doc.id)}
                          size="icon"
                          variant="ghost"
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {showUrl && (
              <div className="space-y-2 rounded-xl bg-muted p-4">
                <Label htmlFor="kb-url">{t("urlLabel")}</Label>
                <div className="flex flex-wrap gap-2">
                  <Input
                    className="min-w-0 flex-1 basis-56"
                    disabled={fetchingUrl}
                    id="kb-url"
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://example.com/faq"
                    type="url"
                    value={url}
                  />
                  <Button
                    disabled={fetchingUrl || !url.trim()}
                    onClick={importUrl}
                  >
                    {fetchingUrl && <Loader2 className="size-4 animate-spin" />}
                    {t("urlFetch")}
                  </Button>
                  <Button onClick={() => setShowUrl(false)} variant="ghost">
                    {t("cancel")}
                  </Button>
                </div>
                <p className="text-sm text-muted-foreground">{t("urlHint")}</p>
              </div>
            )}
            {canEdit && (
              <div className="flex flex-wrap items-center gap-2">
                <Button onClick={openNew} variant="outline">
                  <Plus className="size-4" /> {t("addDoc")}
                </Button>
                <Button
                  aria-expanded={showUrl}
                  onClick={() => setShowUrl((v) => !v)}
                  variant="outline"
                >
                  <Globe className="size-4" /> {t("importUrl")}
                </Button>
                <Button
                  onClick={() => fileRef.current?.click()}
                  variant="outline"
                >
                  <Upload className="size-4" /> {t("uploadFile")}
                </Button>
                <input
                  accept=".txt,.md,.markdown,.csv,.json,.text"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) readFile(file);
                    e.target.value = "";
                  }}
                  ref={fileRef}
                  type="file"
                />
                {hasEmbeddingsKey && docs.length > 0 && (
                  <Button
                    className="ml-auto"
                    disabled={reindexing}
                    onClick={reindex}
                    title={t("reindexTooltip")}
                    variant="ghost"
                  >
                    {reindexing ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <RefreshCw className="size-4" />
                    )}
                    {t("reindex")}
                  </Button>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </Panel>
  );
}
