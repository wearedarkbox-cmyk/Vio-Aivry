"use client";

import { format, isFuture, isToday, isTomorrow, isYesterday } from "date-fns";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import {
  type Appointment,
  APPOINTMENT_STATUS,
  type AppointmentStatus,
} from "@/components/appointments/appointment";
import { AppointmentDialog } from "@/components/appointments/appointment-dialog";
import {
  Check,
  CheckCircle2,
  MessageSquare,
  MoreVertical,
  Pencil,
  Plus,
  Search,
  Trash2,
  XCircle,
} from "@/components/icons";
import { SmoothTabs } from "@/components/kokonutui/smooth-tabs";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { EmptyNote, PageHeader, Panel } from "@/components/ui/panel";
import { StatusTag } from "@/components/ui/tag-chip";
import { useAuth } from "@/hooks/use-auth";
import { createClient } from "@/lib/supabase/client";

type Filter =
  "all" | "today" | "upcoming" | "confirmed" | "completed" | "cancelled";

function dayLabel(date: Date) {
  if (isToday(date)) return "Today";
  if (isTomorrow(date)) return "Tomorrow";
  if (isYesterday(date)) return "Yesterday";
  return format(date, "EEEE");
}

const message = (e: unknown, fallback: string) =>
  e instanceof Error ? e.message : fallback;

export default function AppointmentsPage() {
  const router = useRouter();
  const { accountId } = useAuth();
  const [items, setItems] = useState<Appointment[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  /** "new" opens an empty form, an appointment opens it for editing. */
  const [form, setForm] = useState<Appointment | "new" | null>(null);
  const [deleting, setDeleting] = useState<Appointment | null>(null);

  const load = useCallback(async () => {
    if (!accountId) return;
    try {
      const res = await fetch("/api/appointments");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Couldn't load appointments");
      setItems(data.appointments || []);
      setError(null);
    } catch (e) {
      setError(message(e, "Couldn't load appointments"));
    }
  }, [accountId]);

  useEffect(() => {
     
    void load();
  }, [load]);

  // Bookings the agent makes on WhatsApp appear here as they come in.
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel("appointments-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "appointments" },
        (change) => {
          if (change.eventType === "INSERT") {
            const row = change.new as Appointment;
            setItems((all) =>
              all
                ? all.some((a) => a.id === row.id)
                  ? all
                  : [row, ...all]
                : [row],
            );
          } else if (change.eventType === "UPDATE") {
            const row = change.new as Appointment;
            setItems(
              (all) =>
                all?.map((a) => (a.id === row.id ? { ...a, ...row } : a)) ??
                all,
            );
          } else if (change.eventType === "DELETE") {
            const row = change.old as { id: string };
            setItems((all) => all?.filter((a) => a.id !== row.id) ?? all);
          }
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, []);

  async function setStatus(a: Appointment, status: AppointmentStatus) {
    try {
      const res = await fetch(`/api/appointments/${a.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Couldn't change the status");
      toast.success(
        `Marked as ${APPOINTMENT_STATUS[status].label.toLowerCase()}`,
      );
      void load();
    } catch (e) {
      toast.error(message(e, "Couldn't change the status"));
    }
  }

  async function remove(a: Appointment) {
    setDeleting(null);
    try {
      const res = await fetch(`/api/appointments/${a.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Couldn't delete it");
      toast.success("Appointment deleted");
      void load();
    } catch (e) {
      toast.error(message(e, "Couldn't delete it"));
    }
  }

  const counts = useMemo(() => {
    const c = { today: 0, upcoming: 0 };
    for (const a of items ?? []) {
      if (a.status === "cancelled") continue;
      const at = new Date(a.scheduled_at);
      if (isToday(at)) c.today++;
      if (isFuture(at)) c.upcoming++;
    }
    return c;
  }, [items]);

  /** Coming days first, then past ones, newest first, each grouped by day. */
  const days = useMemo(() => {
    const q = query.trim().toLowerCase();
    const shown = (items ?? []).filter((a) => {
      const at = new Date(a.scheduled_at);
      if (filter === "today" && !isToday(at)) return false;
      if (filter === "upcoming" && (!isFuture(at) || a.status === "cancelled"))
        return false;
      if (
        (filter === "confirmed" ||
          filter === "completed" ||
          filter === "cancelled") &&
        a.status !== filter
      )
        return false;
      return (
        !q ||
        [
          a.customer_name,
          a.customer_phone,
          a.customer_email,
          a.service_type,
          a.notes,
        ].some((v) => v?.toLowerCase().includes(q))
      );
    });
    const groups = new Map<string, { date: Date; rows: Appointment[] }>();
    for (const a of shown) {
      const date = new Date(a.scheduled_at);
      const key = format(date, "yyyy-MM-dd");
      const group = groups.get(key) ?? { date, rows: [] };
      group.rows.push(a);
      groups.set(key, group);
    }
    const all = [...groups.values()];
    for (const g of all)
      g.rows.sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
    const ahead = (g: { date: Date }) => isToday(g.date) || isFuture(g.date);
    return [
      ...all.filter(ahead).sort((a, b) => +a.date - +b.date),
      ...all.filter((g) => !ahead(g)).sort((a, b) => +b.date - +a.date),
    ];
  }, [items, filter, query]);

  return (
    <div>
      <PageHeader
        actions={
          <Button onClick={() => setForm("new")}>
            <Plus className="size-4" />
            Book appointment
          </Button>
        }
        description="Visits and calls booked by your team, or by the agent on WhatsApp."
        title="Appointments"
      />

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <SmoothTabs
          className="max-w-full"
          items={[
            { id: "all", title: "All", count: items?.length },
            { id: "today", title: "Today", count: counts.today },
            { id: "upcoming", title: "Upcoming", count: counts.upcoming },
            { id: "confirmed", title: "Confirmed" },
            { id: "completed", title: "Completed" },
            { id: "cancelled", title: "Cancelled" },
          ]}
          label="Filter appointments"
          onChange={(id) => setFilter(id as Filter)}
          panelId="appointment-list"
          value={filter}
        />
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Search appointments"
            className="pl-9"
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, phone or service"
            type="search"
            value={query}
          />
        </div>
      </div>

      <Panel className="mt-4 py-2 sm:py-2" id="appointment-list">
        {error ? (
          <EmptyNote
            action={
              <Button onClick={load} variant="outline">
                Try again
              </Button>
            }
            hint={error}
            title="Appointments didn't load"
          />
        ) : items === null ? (
          <div className="space-y-3 py-4" role="status">
            <span className="sr-only">Loading appointments</span>
            {[0, 1, 2, 3].map((n) => (
              <div className="h-14 animate-pulse rounded-lg bg-muted" key={n} />
            ))}
          </div>
        ) : days.length === 0 ? (
          <EmptyNote
            action={
              query ? (
                <Button onClick={() => setQuery("")} variant="outline">
                  Clear search
                </Button>
              ) : (
                <Button onClick={() => setForm("new")} variant="outline">
                  <Plus className="size-4" /> Book appointment
                </Button>
              )
            }
            hint={
              query
                ? "Try a different name, phone number or service."
                : "Book one here, or let the agent take bookings on WhatsApp."
            }
            title={
              query ? `Nothing matches "${query}"` : "No appointments here"
            }
          />
        ) : (
          <div className="divide-y divide-border">
            {days.map(({ date, rows }) => (
              <section
                className="grid gap-x-6 py-4 md:grid-cols-[9rem_minmax(0,1fr)]"
                key={format(date, "yyyy-MM-dd")}
              >
                <h2 className="mb-2 flex items-baseline gap-2 md:mb-0 md:block md:pt-2">
                  <span className="font-medium">{dayLabel(date)}</span>
                  <span className="text-sm font-normal text-muted-foreground md:block">
                    {format(date, "d MMMM yyyy")}
                  </span>
                </h2>
                <ul className="divide-y divide-border">
                  {rows.map((a) => {
                    const status =
                      APPOINTMENT_STATUS[a.status] ??
                      APPOINTMENT_STATUS.scheduled;
                    return (
                      <li
                        className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1 py-2.5 sm:grid-cols-[6.5rem_minmax(0,1fr)_auto]"
                        key={a.id}
                      >
                        <p className="col-span-2 text-sm tabular-nums sm:col-span-1 sm:pt-px">
                          {format(new Date(a.scheduled_at), "h:mm a")}
                          <span className="ml-2 text-muted-foreground sm:ml-0 sm:block">
                            {a.duration_minutes} min
                          </span>
                        </p>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span className="min-w-0 font-medium break-words">
                              {a.customer_name}
                            </span>
                            <StatusTag tone={status.tone}>
                              {status.label}
                            </StatusTag>
                          </div>
                          {a.service_type && (
                            <p className="text-sm break-words">
                              {a.service_type}
                            </p>
                          )}
                          {(a.customer_phone || a.customer_email) && (
                            <p className="flex flex-wrap gap-x-4 text-sm text-muted-foreground">
                              {a.customer_phone && (
                                <span>{a.customer_phone}</span>
                              )}
                              {a.customer_email && (
                                <span className="break-all">
                                  {a.customer_email}
                                </span>
                              )}
                            </p>
                          )}
                          {a.notes && (
                            <p className="mt-1 line-clamp-2 max-w-prose text-sm text-muted-foreground">
                              {a.notes}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          {(a.conversation_id || a.customer_phone) && (
                            <Button
                              aria-label={
                                a.conversation_id
                                  ? `Open chat with ${a.customer_name}`
                                  : "Open inbox"
                              }
                              onClick={() =>
                                router.push(
                                  a.conversation_id
                                    ? `/inbox?c=${a.conversation_id}`
                                    : "/inbox",
                                )
                              }
                              size="sm"
                              variant="ghost"
                            >
                              <MessageSquare className="size-4" />
                              <span className="max-sm:sr-only">
                                {a.conversation_id ? "Open chat" : "Open inbox"}
                              </span>
                            </Button>
                          )}
                          <DropdownMenu>
                            <DropdownMenuTrigger
                              aria-label={`Actions for ${a.customer_name}`}
                              className="touch-target relative inline-flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground data-[popup-open]:bg-muted"
                            >
                              <MoreVertical className="size-5" />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => setForm(a)}>
                                <Pencil className="size-4.5" /> Edit
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => setStatus(a, "confirmed")}
                              >
                                <Check className="size-4.5" /> Confirm
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => setStatus(a, "completed")}
                              >
                                <CheckCircle2 className="size-4.5" /> Mark as
                                completed
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => setStatus(a, "cancelled")}
                              >
                                <XCircle className="size-4.5" /> Cancel
                                appointment
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={() => setDeleting(a)}
                                variant="destructive"
                              >
                                <Trash2 className="size-4.5" /> Delete
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </Panel>

      {form && (
        <AppointmentDialog
          appointment={form === "new" ? null : form}
          key={form === "new" ? "new" : form.id}
          onClose={() => setForm(null)}
          onSaved={() => {
            setForm(null);
            void load();
          }}
        />
      )}

      <Dialog
        onOpenChange={(open) => !open && setDeleting(null)}
        open={deleting !== null}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete this appointment?</DialogTitle>
            <DialogDescription>
              {deleting?.customer_name}&apos;s booking will be removed for the
              whole team. To keep a record, cancel it instead.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setDeleting(null)} variant="outline">
              Keep it
            </Button>
            <Button
              onClick={() => deleting && remove(deleting)}
              variant="destructive"
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
