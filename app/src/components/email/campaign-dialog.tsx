"use client";

import {
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";

import { Field } from "@/components/agents/fields";
import {
  AlertCircle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Search,
  Tag,
  Upload,
  Users,
  X,
} from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/use-auth";
import { createClient } from "@/lib/supabase/client";

import {
  type EmailCampaign,
  type RecipientPerson,
  emailApi,
  isValidEmail,
  parseCsvRecipients,
  parseRecipientsDetailed,
  personalise,
} from "./email";

const VARIABLES = [
  { token: "{{first_name}}", label: "First name" },
  { token: "{{name}}", label: "Full name" },
  { token: "{{company}}", label: "Company" },
  { token: "{{email}}", label: "Email" },
];

interface CrmContactRow {
  id: string;
  name: string | null;
  email: string;
  company: string | null;
  tags: string[];
}

interface AppointmentRow {
  id: string;
  customer_name: string | null;
  customer_email: string;
  service_type: string | null;
  status: string | null;
  scheduled_at: string | null;
}

const PACE_OPTIONS = [
  { value: "2000", label: "Safe — 2s delay between emails (recommended)" },
  { value: "1000", label: "Balanced — 1s delay between emails" },
  { value: "0", label: "Fast — send without delay" },
];

export function CampaignDialog({
  onClose,
  onSent,
}: {
  onClose: () => void;
  onSent: () => void;
}) {
  const { accountId } = useAuth();
  const [name, setName] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [delayMs, setDelayMs] = useState("2000");
  const [sending, setSending] = useState(false);

  // Audience sources
  const [sourceTab, setSourceTab] = useState("contacts");
  const [loadingSources, setLoadingSources] = useState(true);
  const [crmContacts, setCrmContacts] = useState<CrmContactRow[]>([]);
  const [appointments, setAppointments] = useState<AppointmentRow[]>([]);

  // Filters
  const [contactSearch, setContactSearch] = useState("");
  const [selectedTag, setSelectedTag] = useState("all");
  const [apptSearch, setApptSearch] = useState("");
  const [apptStatus, setApptStatus] = useState("all");

  // Manual paste + CSV uploads
  const [manualText, setManualText] = useState("");
  const [csvRecipients, setCsvRecipients] = useState<RecipientPerson[]>([]);
  const [csvInvalidCount, setCsvInvalidCount] = useState(0);
  const [draggingCsv, setDraggingCsv] = useState(false);

  // Selected recipients keyed by lowercase email (deduplicated across all sources)
  const [pickedContacts, setPickedContacts] = useState<
    Record<string, RecipientPerson>
  >({});
  const [pickedAppts, setPickedAppts] = useState<
    Record<string, RecipientPerson>
  >({});
  const [removedEmails, setRemovedEmails] = useState<Record<string, true>>({});

  // Preview switcher & active input for variable insertion
  const [previewIdx, setPreviewIdx] = useState(0);
  const [activeField, setActiveField] = useState<"subject" | "body">("body");
  const subjectRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    async function loadSources() {
      setLoadingSources(true);
      try {
        const supabase = createClient();
        let contactsQ = supabase
          .from("contacts")
          .select("id, name, email, company, contact_tags(tag:tags(name))")
          .not("email", "is", null)
          .neq("email", "")
          .order("created_at", { ascending: false })
          .limit(500);

        let apptsQ = supabase
          .from("appointments")
          .select(
            "id, customer_name, customer_email, service_type, status, scheduled_at",
          )
          .not("customer_email", "is", null)
          .neq("customer_email", "")
          .order("scheduled_at", { ascending: false })
          .limit(500);

        if (accountId) {
          contactsQ = contactsQ.eq("account_id", accountId);
          apptsQ = apptsQ.eq("account_id", accountId);
        }

        const [cRes, aRes] = await Promise.all([contactsQ, apptsQ]);

        if (!active) return;

        if (!cRes.error && Array.isArray(cRes.data)) {
          const rows: CrmContactRow[] = cRes.data
            .filter((r) => typeof r.email === "string" && isValidEmail(r.email))
            .map((r) => {
              const rawTags = Array.isArray(r.contact_tags)
                ? r.contact_tags
                : [];
              const tags = rawTags
                .map((ct: { tag?: { name?: string } | { name?: string }[] | null }) => {
                  if (!ct?.tag) return null;
                  if (Array.isArray(ct.tag)) return ct.tag[0]?.name ?? null;
                  return ct.tag.name ?? null;
                })
                .filter((t): t is string => Boolean(t));
              return {
                id: r.id as string,
                name: (r.name as string | null) ?? null,
                email: (r.email as string).trim(),
                company: (r.company as string | null) ?? null,
                tags,
              };
            });
          setCrmContacts(rows);
        }

        if (!aRes.error && Array.isArray(aRes.data)) {
          const rows: AppointmentRow[] = aRes.data
            .filter(
              (r) =>
                typeof r.customer_email === "string" &&
                isValidEmail(r.customer_email),
            )
            .map((r) => ({
              id: r.id as string,
              customer_name: (r.customer_name as string | null) ?? null,
              customer_email: (r.customer_email as string).trim(),
              service_type: (r.service_type as string | null) ?? null,
              status: (r.status as string | null) ?? null,
              scheduled_at: (r.scheduled_at as string | null) ?? null,
            }));
          setAppointments(rows);
        }
      } finally {
        if (active) setLoadingSources(false);
      }
    }
    loadSources();
    return () => {
      active = false;
    };
  }, [accountId]);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const c of crmContacts) {
      for (const t of c.tags) set.add(t);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [crmContacts]);

  const filteredContacts = useMemo(() => {
    const q = contactSearch.trim().toLowerCase();
    return crmContacts.filter((c) => {
      if (selectedTag !== "all" && !c.tags.includes(selectedTag)) return false;
      if (!q) return true;
      return (
        c.email.toLowerCase().includes(q) ||
        (c.name || "").toLowerCase().includes(q) ||
        (c.company || "").toLowerCase().includes(q)
      );
    });
  }, [crmContacts, contactSearch, selectedTag]);

  const filteredAppts = useMemo(() => {
    const q = apptSearch.trim().toLowerCase();
    return appointments.filter((a) => {
      if (
        apptStatus !== "all" &&
        (a.status || "").toLowerCase() !== apptStatus.toLowerCase()
      ) {
        return false;
      }
      if (!q) return true;
      return (
        a.customer_email.toLowerCase().includes(q) ||
        (a.customer_name || "").toLowerCase().includes(q) ||
        (a.service_type || "").toLowerCase().includes(q)
      );
    });
  }, [appointments, apptSearch, apptStatus]);

  const manualParsed = useMemo(
    () => parseRecipientsDetailed(manualText, "manual"),
    [manualText],
  );

  // Merge & deduplicate all selected recipients
  const people = useMemo(() => {
    const map = new Map<string, RecipientPerson>();
    const add = (p: RecipientPerson) => {
      const key = p.email.trim().toLowerCase();
      if (!key || removedEmails[key] || !isValidEmail(key)) return;
      if (!map.has(key)) map.set(key, p);
    };
    Object.values(pickedContacts).forEach(add);
    Object.values(pickedAppts).forEach(add);
    csvRecipients.forEach(add);
    manualParsed.valid.forEach(add);
    return Array.from(map.values());
  }, [pickedContacts, pickedAppts, csvRecipients, manualParsed.valid, removedEmails]);

  const safePreviewIdx = people.length > 0 ? previewIdx % people.length : 0;
  const previewPerson = people[safePreviewIdx] ?? {
    email: "customer@example.com",
    name: "Asha Menon",
    company: "Menon Interiors",
  };

  function toggleContact(c: CrmContactRow) {
    const key = c.email.toLowerCase();
    setRemovedEmails((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setPickedContacts((prev) => {
      if (prev[key]) {
        const next = { ...prev };
        delete next[key];
        return next;
      }
      return {
        ...prev,
        [key]: {
          email: c.email,
          name: c.name || c.email,
          company: c.company || "",
          source: "contacts",
        },
      };
    });
  }

  function toggleAllFilteredContacts() {
    const allSelected =
      filteredContacts.length > 0 &&
      filteredContacts.every((c) => Boolean(pickedContacts[c.email.toLowerCase()]));
    setPickedContacts((prev) => {
      const next = { ...prev };
      if (allSelected) {
        for (const c of filteredContacts) delete next[c.email.toLowerCase()];
      } else {
        for (const c of filteredContacts) {
          const key = c.email.toLowerCase();
          next[key] = {
            email: c.email,
            name: c.name || c.email,
            company: c.company || "",
            source: "contacts",
          };
        }
      }
      return next;
    });
  }

  function toggleAppt(a: AppointmentRow) {
    const key = a.customer_email.toLowerCase();
    setRemovedEmails((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setPickedAppts((prev) => {
      if (prev[key]) {
        const next = { ...prev };
        delete next[key];
        return next;
      }
      return {
        ...prev,
        [key]: {
          email: a.customer_email,
          name: a.customer_name || a.customer_email,
          company: a.service_type || "",
          source: "appointments",
        },
      };
    });
  }

  function toggleAllFilteredAppts() {
    const allSelected =
      filteredAppts.length > 0 &&
      filteredAppts.every((a) =>
        Boolean(pickedAppts[a.customer_email.toLowerCase()]),
      );
    setPickedAppts((prev) => {
      const next = { ...prev };
      if (allSelected) {
        for (const a of filteredAppts)
          delete next[a.customer_email.toLowerCase()];
      } else {
        for (const a of filteredAppts) {
          const key = a.customer_email.toLowerCase();
          next[key] = {
            email: a.customer_email,
            name: a.customer_name || a.customer_email,
            company: a.service_type || "",
            source: "appointments",
          };
        }
      }
      return next;
    });
  }

  function handleCsvText(text: string) {
    const { valid, invalid } = parseCsvRecipients(text);
    setCsvRecipients((prev) => {
      const map = new Map(prev.map((p) => [p.email.toLowerCase(), p]));
      for (const p of valid) map.set(p.email.toLowerCase(), p);
      return Array.from(map.values());
    });
    setCsvInvalidCount(invalid.length);
    if (valid.length > 0) {
      toast.success(`Imported ${valid.length} email${valid.length === 1 ? "" : "s"} from CSV`);
    } else {
      toast.error("No valid email addresses found in the uploaded file.");
    }
  }

  function onFileSelected(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    file.text().then(handleCsvText);
    e.target.value = "";
  }

  function onDropCsv(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDraggingCsv(false);
    const file = e.dataTransfer.files?.[0];
    if (file) file.text().then(handleCsvText);
  }

  function removeRecipient(email: string) {
    const key = email.toLowerCase();
    setPickedContacts((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setPickedAppts((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setCsvRecipients((prev) =>
      prev.filter((p) => p.email.toLowerCase() !== key),
    );
    if (manualParsed.valid.some((p) => p.email.toLowerCase() === key)) {
      setRemovedEmails((prev) => ({ ...prev, [key]: true }));
    }
  }

  function clearAllRecipients() {
    setPickedContacts({});
    setPickedAppts({});
    setCsvRecipients([]);
    setCsvInvalidCount(0);
    setManualText("");
    setRemovedEmails({});
  }

  function insert(token: string) {
    if (activeField === "subject") {
      const inp = subjectRef.current;
      const start = inp?.selectionStart ?? subject.length;
      const end = inp?.selectionEnd ?? subject.length;
      setSubject(subject.slice(0, start) + token + subject.slice(end));
      requestAnimationFrame(() => {
        inp?.focus();
        inp?.setSelectionRange(start + token.length, start + token.length);
      });
      return;
    }
    const area = bodyRef.current;
    const start = area?.selectionStart ?? body.length;
    const end = area?.selectionEnd ?? body.length;
    setBody(body.slice(0, start) + token + body.slice(end));
    requestAnimationFrame(() => {
      area?.focus();
      area?.setSelectionRange(start + token.length, start + token.length);
    });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (people.length === 0) return;
    setSending(true);
    const data = await emailApi<{ broadcast: EmailCampaign }>(
      "broadcasts",
      {
        campaignName: name.trim(),
        subject: subject.trim(),
        bodyTemplate: body.trim(),
        recipients: people,
        delayMs: Number(delayMs) || 0,
      },
      "The campaign didn't go out. Check your mail settings.",
    );
    setSending(false);
    if (!data) return;
    const { sentCount = 0, totalCount = 0 } = data.broadcast;
    const report = `${sentCount} of ${totalCount} emails sent`;
    if (sentCount < totalCount) toast.warning(report);
    else toast.success(report);
    onSent();
  }

  const allContactsChecked =
    filteredContacts.length > 0 &&
    filteredContacts.every((c) => Boolean(pickedContacts[c.email.toLowerCase()]));
  const allApptsChecked =
    filteredAppts.length > 0 &&
    filteredAppts.every((a) =>
      Boolean(pickedAppts[a.customer_email.toLowerCase()]),
    );

  return (
    <Dialog onOpenChange={(open) => !(open || sending) && onClose()} open>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>New email campaign</DialogTitle>
          <DialogDescription>
            Select recipients from CRM contacts, appointments, or bulk CSV/paste.
            Each person gets a personalized copy.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit}>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,21rem)]">
            <div className="min-w-0 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field htmlFor="ec-name" label="Campaign name">
                  <Input
                    id="ec-name"
                    onChange={(e) => setName(e.target.value)}
                    placeholder="December follow-up"
                    required
                    value={name}
                  />
                </Field>
                <Field htmlFor="ec-pace" label="Sending pace">
                  <Select onValueChange={(v) => v && setDelayMs(v)} value={delayMs}>
                    <SelectTrigger id="ec-pace">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PACE_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </div>

              {/* Multi-source Recipient Picker */}
              <div className="rounded-xl border border-border bg-card p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-medium">
                    Recipients ({people.length})
                  </span>
                  {people.length > 0 && (
                    <Button
                      onClick={clearAllRecipients}
                      size="sm"
                      type="button"
                      variant="ghost"
                    >
                      Clear all
                    </Button>
                  )}
                </div>

                <Tabs onValueChange={setSourceTab} value={sourceTab}>
                  <TabsList className="grid w-full grid-cols-3">
                    <TabsTrigger className="gap-1.5" value="contacts">
                      <Users className="size-3.5" />
                      Contacts ({crmContacts.length})
                    </TabsTrigger>
                    <TabsTrigger className="gap-1.5" value="appointments">
                      <Calendar className="size-3.5" />
                      Appointments ({appointments.length})
                    </TabsTrigger>
                    <TabsTrigger className="gap-1.5" value="manual">
                      <Upload className="size-3.5" />
                      Paste / CSV
                    </TabsTrigger>
                  </TabsList>

                  {/* Contacts Tab */}
                  <TabsContent className="mt-3 space-y-2.5" value="contacts">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative min-w-[12rem] flex-1">
                        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          className="h-8 pl-8 text-xs"
                          onChange={(e) => setContactSearch(e.target.value)}
                          placeholder="Search contacts with email..."
                          value={contactSearch}
                        />
                      </div>
                      {allTags.length > 0 && (
                        <Select
                          onValueChange={(v) => setSelectedTag(v ?? "all")}
                          value={selectedTag}
                        >
                          <SelectTrigger className="h-8 w-40 text-xs">
                            <Tag className="mr-1.5 size-3 text-muted-foreground" />
                            <SelectValue placeholder="All tags" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">All tags</SelectItem>
                            {allTags.map((t) => (
                              <SelectItem key={t} value={t}>
                                {t}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                      {filteredContacts.length > 0 && (
                        <Button
                          className="h-8 text-xs"
                          onClick={toggleAllFilteredContacts}
                          size="sm"
                          type="button"
                          variant="outline"
                        >
                          {allContactsChecked ? "Deselect all" : "Select all"}
                        </Button>
                      )}
                    </div>

                    <div className="max-h-40 overflow-y-auto rounded-lg border border-border divide-y divide-border">
                      {loadingSources ? (
                        <div className="flex items-center justify-center gap-2 py-6 text-xs text-muted-foreground">
                          <Loader2 className="size-3.5 animate-spin" />
                          Loading contacts...
                        </div>
                      ) : filteredContacts.length === 0 ? (
                        <p className="px-3 py-5 text-center text-xs text-muted-foreground">
                          {crmContacts.length === 0
                            ? "No CRM contacts have an email address saved yet. Add emails on the Contacts page or use Paste / CSV."
                            : "No contacts match your search or tag filter."}
                        </p>
                      ) : (
                        filteredContacts.map((c) => {
                          const checked = Boolean(
                            pickedContacts[c.email.toLowerCase()],
                          );
                          return (
                            <label
                              className="flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-xs hover:bg-muted/60"
                              key={c.id}
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <Checkbox
                                  checked={checked}
                                  onCheckedChange={() => toggleContact(c)}
                                />
                                <div className="min-w-0">
                                  <p className="truncate font-medium">
                                    {c.name || c.email}
                                  </p>
                                  <p className="truncate text-muted-foreground">
                                    {c.email}
                                    {c.company ? ` • ${c.company}` : ""}
                                  </p>
                                </div>
                              </div>
                              {c.tags.length > 0 && (
                                <div className="flex shrink-0 gap-1">
                                  {c.tags.slice(0, 2).map((t) => (
                                    <Badge
                                      className="text-[10px]"
                                      key={t}
                                      variant="secondary"
                                    >
                                      {t}
                                    </Badge>
                                  ))}
                                </div>
                              )}
                            </label>
                          );
                        })
                      )}
                    </div>
                  </TabsContent>

                  {/* Appointments Tab */}
                  <TabsContent className="mt-3 space-y-2.5" value="appointments">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative min-w-[12rem] flex-1">
                        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          className="h-8 pl-8 text-xs"
                          onChange={(e) => setApptSearch(e.target.value)}
                          placeholder="Search bookings with email..."
                          value={apptSearch}
                        />
                      </div>
                      <Select onValueChange={(v) => setApptStatus(v ?? "all")} value={apptStatus}>
                        <SelectTrigger className="h-8 w-36 text-xs">
                          <SelectValue placeholder="All statuses" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All statuses</SelectItem>
                          <SelectItem value="scheduled">Scheduled</SelectItem>
                          <SelectItem value="confirmed">Confirmed</SelectItem>
                          <SelectItem value="completed">Completed</SelectItem>
                          <SelectItem value="cancelled">Cancelled</SelectItem>
                        </SelectContent>
                      </Select>
                      {filteredAppts.length > 0 && (
                        <Button
                          className="h-8 text-xs"
                          onClick={toggleAllFilteredAppts}
                          size="sm"
                          type="button"
                          variant="outline"
                        >
                          {allApptsChecked ? "Deselect all" : "Select all"}
                        </Button>
                      )}
                    </div>

                    <div className="max-h-40 overflow-y-auto rounded-lg border border-border divide-y divide-border">
                      {loadingSources ? (
                        <div className="flex items-center justify-center gap-2 py-6 text-xs text-muted-foreground">
                          <Loader2 className="size-3.5 animate-spin" />
                          Loading appointments...
                        </div>
                      ) : filteredAppts.length === 0 ? (
                        <p className="px-3 py-5 text-center text-xs text-muted-foreground">
                          {appointments.length === 0
                            ? "No appointments have a customer email saved yet."
                            : "No appointments match your filter."}
                        </p>
                      ) : (
                        filteredAppts.map((a) => {
                          const checked = Boolean(
                            pickedAppts[a.customer_email.toLowerCase()],
                          );
                          return (
                            <label
                              className="flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-xs hover:bg-muted/60"
                              key={a.id}
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <Checkbox
                                  checked={checked}
                                  onCheckedChange={() => toggleAppt(a)}
                                />
                                <div className="min-w-0">
                                  <p className="truncate font-medium">
                                    {a.customer_name || a.customer_email}
                                  </p>
                                  <p className="truncate text-muted-foreground">
                                    {a.customer_email}
                                    {a.service_type
                                      ? ` • ${a.service_type}`
                                      : ""}
                                  </p>
                                </div>
                              </div>
                              {a.status && (
                                <Badge
                                  className="shrink-0 text-[10px]"
                                  variant="secondary"
                                >
                                  {a.status}
                                </Badge>
                              )}
                            </label>
                          );
                        })
                      )}
                    </div>
                  </TabsContent>

                  {/* Paste / CSV Tab */}
                  <TabsContent className="mt-3 space-y-2.5" value="manual">
                    <div
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed px-3 py-2.5 text-xs transition-colors ${
                        draggingCsv
                          ? "border-primary bg-primary/5"
                          : "border-border bg-muted/40"
                      }`}
                      onDragLeave={() => setDraggingCsv(false)}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDraggingCsv(true);
                      }}
                      onDrop={onDropCsv}
                    >
                      <span className="text-muted-foreground">
                        Drop a <code>.csv</code> file here (headers: email, name,
                        company) or
                      </span>
                      <input
                        accept=".csv,.txt,text/csv"
                        className="hidden"
                        onChange={onFileSelected}
                        ref={fileInputRef}
                        type="file"
                      />
                      <Button
                        className="h-7 text-xs"
                        onClick={() => fileInputRef.current?.click()}
                        size="sm"
                        type="button"
                        variant="secondary"
                      >
                        <Upload className="mr-1.5 size-3" />
                        Upload CSV
                      </Button>
                    </div>

                    <Textarea
                      className="max-h-36 font-mono text-xs"
                      id="ec-to"
                      onChange={(e) => {
                        setRemovedEmails({});
                        setManualText(e.target.value);
                      }}
                      placeholder={
                        "asha@example.com, Asha Menon, Menon Interiors\nrahul@example.com, Rahul Verma"
                      }
                      rows={3}
                      value={manualText}
                    />

                    {(manualParsed.invalid.length > 0 || csvInvalidCount > 0) && (
                      <div className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400">
                        <AlertCircle className="size-3.5 shrink-0" />
                        <span>
                          Skipped{" "}
                          {manualParsed.invalid.length + csvInvalidCount}{" "}
                          invalid email line(s).
                        </span>
                      </div>
                    )}
                  </TabsContent>
                </Tabs>

                {/* Selected Recipient Chips */}
                {people.length > 0 && (
                  <div className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto pt-1">
                    {people.map((p) => (
                      <span
                        className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2.5 py-0.5 text-xs"
                        key={p.email.toLowerCase()}
                      >
                        <span className="max-w-[14rem] truncate">
                          {p.name && p.name !== p.email
                            ? `${p.name} <${p.email}>`
                            : p.email}
                        </span>
                        <button
                          aria-label={`Remove ${p.email}`}
                          className="text-muted-foreground hover:text-foreground"
                          onClick={() => removeRecipient(p.email)}
                          type="button"
                        >
                          <X className="size-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <Field htmlFor="ec-subject" label="Subject">
                <Input
                  id="ec-subject"
                  onChange={(e) => setSubject(e.target.value)}
                  onFocus={() => setActiveField("subject")}
                  placeholder="An update for {{first_name}}"
                  ref={subjectRef}
                  required
                  value={subject}
                />
              </Field>
              <Field htmlFor="ec-body" label="Email">
                <Textarea
                  className="max-h-72"
                  id="ec-body"
                  onChange={(e) => setBody(e.target.value)}
                  onFocus={() => setActiveField("body")}
                  ref={bodyRef}
                  required
                  rows={6}
                  value={body}
                />
              </Field>
              <div>
                <p className="text-xs text-muted-foreground">
                  Insert personalization into{" "}
                  <span className="font-medium text-foreground">
                    {activeField === "subject" ? "Subject" : "Email body"}
                  </span>
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {VARIABLES.map((v) => (
                    <Button
                      key={v.token}
                      onClick={() => insert(v.token)}
                      size="sm"
                      type="button"
                      variant="secondary"
                    >
                      {v.label}
                    </Button>
                  ))}
                </div>
              </div>
            </div>

            {/* Live Personalization Preview */}
            <div className="min-w-0 rounded-xl bg-muted p-4 flex flex-col">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-muted-foreground">
                  {people.length > 0
                    ? `Preview (${safePreviewIdx + 1} of ${people.length})`
                    : "Preview with a sample person"}
                </p>
                {people.length > 1 && (
                  <div className="flex items-center gap-1">
                    <Button
                      aria-label="Previous recipient"
                      className="size-6 p-0"
                      onClick={() =>
                        setPreviewIdx(
                          (safePreviewIdx - 1 + people.length) % people.length,
                        )
                      }
                      size="sm"
                      type="button"
                      variant="ghost"
                    >
                      <ChevronLeft className="size-3.5" />
                    </Button>
                    <Button
                      aria-label="Next recipient"
                      className="size-6 p-0"
                      onClick={() =>
                        setPreviewIdx((safePreviewIdx + 1) % people.length)
                      }
                      size="sm"
                      type="button"
                      variant="ghost"
                    >
                      <ChevronRight className="size-3.5" />
                    </Button>
                  </div>
                )}
              </div>
              <p className="mt-1 truncate text-xs text-muted-foreground">
                To: {previewPerson.email}
              </p>
              <p className="mt-3 font-medium break-words">
                {personalise(subject, previewPerson) || "Your subject"}
              </p>
              <p className="mt-2 break-words whitespace-pre-wrap text-sm">
                {personalise(body, previewPerson) || (
                  <span className="text-muted-foreground">
                    Your email appears here as you write it.
                  </span>
                )}
              </p>
            </div>
          </div>

          <DialogFooter className="mt-6">
            <Button
              disabled={sending}
              onClick={onClose}
              type="button"
              variant="outline"
            >
              Cancel
            </Button>
            <Button disabled={sending || people.length === 0} type="submit">
              {sending && <Loader2 className="size-4 animate-spin" />}
              {sending
                ? "Sending"
                : people.length === 0
                  ? "Send emails"
                  : `Send ${people.length} ${people.length === 1 ? "email" : "emails"}`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
