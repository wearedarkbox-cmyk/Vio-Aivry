"use client";

import { TagChip } from "@/components/ui/tag-chip";
import { useState, useEffect, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import type { Contact, Deal, ContactNote, Tag } from "@/types";
import { Phone, Mail, Copy, Check } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { PersonAvatar } from "@/components/ui/person-avatar";
import { Textarea } from "@/components/ui/textarea";
import { formatCurrency } from "@/lib/currency";
import { format } from "date-fns";
import { useTranslations } from "next-intl";

interface ContactSidebarProps {
  contact: Contact | null;
}

export function ContactSidebar({ contact }: ContactSidebarProps) {
  const tSidebar = useTranslations("Inbox.sidebar");

  const { accountId, defaultCurrency } = useAuth();
  const [copied, setCopied] = useState(false);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [notes, setNotes] = useState<ContactNote[]>([]);
  const [tags, setTags] = useState<(Tag & { contact_tag_id: string })[]>([]);
  const [newNote, setNewNote] = useState("");
  const [addingNote, setAddingNote] = useState(false);

  const fetchContactData = useCallback(async () => {
    if (!contact) return;

    const supabase = createClient();

    // Fetch deals, notes, and tags in parallel
    const [dealsRes, notesRes, tagsRes] = await Promise.all([
      supabase
        .from("deals")
        .select("*, stage:pipeline_stages(*)")
        .eq("contact_id", contact.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("contact_notes")
        .select("*")
        .eq("contact_id", contact.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("contact_tags")
        .select("id, tag_id, tags(*)")
        .eq("contact_id", contact.id),
    ]);

    if (dealsRes.data) setDeals(dealsRes.data);
    if (notesRes.data) setNotes(notesRes.data);
    if (tagsRes.data) {
      const mapped = tagsRes.data
        .filter((ct: Record<string, unknown>) => ct.tags)
        .map((ct: Record<string, unknown>) => ({
          ...(ct.tags as Tag),
          contact_tag_id: ct.id as string,
        }));
      setTags(mapped);
    }
  }, [contact]);

  // Load on contact change. setContactData/setTags run inside async
  // Supabase callbacks, not synchronously in the effect body.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchContactData();
  }, [fetchContactData]);

  const handleCopyPhone = useCallback(async () => {
    if (!contact?.phone) return;
    await navigator.clipboard.writeText(contact.phone);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    // Dep is the whole `contact` object (not `contact?.phone`) so the
    // React Compiler's inference agrees with the manual dep list —
    // fixes the `preserve-manual-memoization` lint error.
  }, [contact]);

  const handleAddNote = useCallback(async () => {
    if (!contact || !newNote.trim()) return;
    if (!accountId) return;
    setAddingNote(true);

    const supabase = createClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const user = session?.user;

    const { data, error } = await supabase
      .from("contact_notes")
      .insert({
        contact_id: contact.id,
        account_id: accountId,
        user_id: user?.id,
        note_text: newNote.trim(),
      })
      .select()
      .single();

    if (!error && data) {
      setNotes((prev) => [data, ...prev]);
      setNewNote("");
    }
    setAddingNote(false);
  }, [contact, newNote, accountId]);

  if (!contact) return null;

  const displayName = contact.name || contact.phone;
  const heading = "text-sm font-medium";

  return (
    <div className="scroll-quiet h-full overflow-y-auto px-5 pt-5 pb-8">
      <div className="flex items-center gap-3.5">
        <PersonAvatar
          className="size-14 text-lg"
          name={displayName}
          src={contact.avatar_url}
        />
        <div className="min-w-0">
          <h3 className="truncate text-lg leading-6 font-medium">
            {displayName}
          </h3>
          {contact.company ? (
            <p className="truncate text-sm text-muted-foreground">
              {contact.company}
            </p>
          ) : null}
        </div>
      </div>

      <div className="-mx-2 mt-4 text-sm">
        <button
          className="flex h-10 w-full items-center gap-3 rounded-lg px-2 text-left transition-colors duration-150 hover:bg-muted"
          onClick={handleCopyPhone}
          title={tSidebar("copyPhone")}
          type="button"
        >
          <Phone className="size-4.5 text-muted-foreground" />
          <span className="flex-1 tabular-nums">{contact.phone}</span>
          {copied ? (
            <Check className="size-4 text-primary" />
          ) : (
            <Copy className="size-4 text-muted-foreground" />
          )}
        </button>
        {contact.email ? (
          <a
            className="flex h-10 items-center gap-3 rounded-lg px-2 transition-colors duration-150 hover:bg-muted"
            href={`mailto:${contact.email}`}
          >
            <Mail className="size-4.5 shrink-0 text-muted-foreground" />
            <span className="truncate">{contact.email}</span>
          </a>
        ) : null}
      </div>

      <section className="mt-6">
        <h4 className={heading}>{tSidebar("tags")}</h4>
        {tags.length === 0 ? (
          <p className="mt-1 text-sm text-muted-foreground">
            {tSidebar("noTags")}
          </p>
        ) : (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {tags.map((tag) => (
              <TagChip color={tag.color} key={tag.contact_tag_id}>
                {tag.name}
              </TagChip>
            ))}
          </div>
        )}
      </section>

      <section className="mt-6">
        <h4 className={heading}>{tSidebar("deals")}</h4>
        {deals.length === 0 ? (
          <p className="mt-1 text-sm text-muted-foreground">
            {tSidebar("noDeals")}
          </p>
        ) : (
          <ul className="mt-1 divide-y divide-border">
            {deals.map((deal) => (
              <li className="py-2.5" key={deal.id}>
                <p className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate">{deal.title}</span>
                  <span className="shrink-0 font-medium tabular-nums">
                    {formatCurrency(
                      deal.value,
                      deal.currency ?? defaultCurrency,
                    )}
                  </span>
                </p>
                {deal.stage ? (
                  <p className="mt-0.5 flex items-center gap-2 text-sm text-muted-foreground">
                    <span
                      aria-hidden="true"
                      className="size-2.5 shrink-0 rounded-[3px]"
                      style={{ backgroundColor: deal.stage.color }}
                    />
                    {deal.stage.name}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-6">
        <h4 className={heading}>{tSidebar("notes")}</h4>
        <Textarea
          aria-label={tSidebar("addNotePlaceholder")}
          className="mt-2 min-h-18 resize-none"
          onChange={(e) => setNewNote(e.target.value)}
          placeholder={tSidebar("addNotePlaceholder")}
          rows={2}
          value={newNote}
        />
        {newNote.trim() ? (
          <Button
            className="mt-2"
            disabled={addingNote}
            onClick={handleAddNote}
            size="sm"
          >
            {tSidebar("saveNote")}
          </Button>
        ) : null}
        <ul className="mt-3 divide-y divide-border">
          {notes.map((note) => (
            <li className="py-3" key={note.id}>
              <p className="text-sm break-words whitespace-pre-wrap">
                {note.note_text}
              </p>
              <time
                className="mt-1 block text-xs text-muted-foreground tabular-nums"
                dateTime={note.created_at}
              >
                {format(new Date(note.created_at), "d MMM yyyy, h:mm a")}
              </time>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
