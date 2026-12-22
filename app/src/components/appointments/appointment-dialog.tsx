"use client";

import { addDays, format } from "date-fns";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";

import { Field, PickList } from "@/components/agents/fields";
import { Loader2 } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

import {
  type Appointment,
  APPOINTMENT_STATUS,
  type AppointmentStatus,
} from "./appointment";

const DURATIONS = [15, 30, 45, 60, 90];

export function AppointmentDialog({
  appointment,
  onClose,
  onSaved,
}: {
  appointment: Appointment | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const at = appointment ? new Date(appointment.scheduled_at) : null;
  const [name, setName] = useState(appointment?.customer_name ?? "");
  const [phone, setPhone] = useState(appointment?.customer_phone ?? "");
  const [email, setEmail] = useState(appointment?.customer_email ?? "");
  const [date, setDate] = useState(
    format(at ?? addDays(new Date(), 1), "yyyy-MM-dd"),
  );
  const [time, setTime] = useState(at ? format(at, "HH:mm") : "10:00");
  const [duration, setDuration] = useState(
    String(appointment?.duration_minutes || 30),
  );
  const [service, setService] = useState(appointment?.service_type ?? "");
  const [notes, setNotes] = useState(appointment?.notes ?? "");
  const [status, setStatus] = useState<AppointmentStatus>(
    appointment?.status ?? "scheduled",
  );
  const [saving, setSaving] = useState(false);

  // An older booking may have a length that is not in the list.
  const durations = DURATIONS.includes(Number(duration))
    ? DURATIONS
    : [...DURATIONS, Number(duration)].sort((a, b) => a - b);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Enter the customer's name");
      return;
    }
    if (!(date && time)) {
      toast.error("Choose a date and time");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(
        appointment
          ? `/api/appointments/${appointment.id}`
          : "/api/appointments",
        {
          method: appointment ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            customer_name: name.trim(),
            customer_phone: phone.trim() || undefined,
            customer_email: email.trim() || undefined,
            scheduled_at: new Date(`${date}T${time}:00`).toISOString(),
            duration_minutes: Number.parseInt(duration, 10) || 30,
            service_type: service.trim() || undefined,
            notes: notes.trim() || undefined,
            status,
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Couldn't save it");
      toast.success(appointment ? "Appointment updated" : "Appointment booked");
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't save it");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog onOpenChange={(open) => !open && onClose()} open>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {appointment ? "Edit appointment" : "Book an appointment"}
          </DialogTitle>
          <DialogDescription>
            Times are in this device&apos;s time zone.
          </DialogDescription>
        </DialogHeader>
        <form className="grid gap-4 sm:grid-cols-6" onSubmit={submit}>
          <Field
            className="sm:col-span-6"
            htmlFor="ap-name"
            label="Customer name"
          >
            <Input
              autoComplete="off"
              id="ap-name"
              onChange={(e) => setName(e.target.value)}
              required
              value={name}
            />
          </Field>
          <Field
            className="sm:col-span-3"
            htmlFor="ap-phone"
            label="WhatsApp number"
          >
            <Input
              autoComplete="off"
              id="ap-phone"
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              type="tel"
              value={phone}
            />
          </Field>
          <Field className="sm:col-span-3" htmlFor="ap-email" label="Email">
            <Input
              autoComplete="off"
              id="ap-email"
              onChange={(e) => setEmail(e.target.value)}
              type="email"
              value={email}
            />
          </Field>
          <Field className="sm:col-span-2" htmlFor="ap-date" label="Date">
            <Input
              id="ap-date"
              onChange={(e) => setDate(e.target.value)}
              required
              type="date"
              value={date}
            />
          </Field>
          <Field className="sm:col-span-2" htmlFor="ap-time" label="Time">
            <Input
              id="ap-time"
              onChange={(e) => setTime(e.target.value)}
              required
              type="time"
              value={time}
            />
          </Field>
          <Field className="sm:col-span-2" htmlFor="ap-length" label="Length">
            <PickList
              id="ap-length"
              onChange={setDuration}
              options={durations.map((m) => ({
                value: String(m),
                label: m === 60 ? "1 hour" : `${m} minutes`,
              }))}
              value={duration}
            />
          </Field>
          <Field
            className="sm:col-span-3"
            htmlFor="ap-service"
            label="Service or purpose"
          >
            <Input
              id="ap-service"
              onChange={(e) => setService(e.target.value)}
              placeholder="e.g. Consultation"
              value={service}
            />
          </Field>
          <Field className="sm:col-span-3" htmlFor="ap-status" label="Status">
            <PickList
              id="ap-status"
              onChange={(v) => setStatus(v as AppointmentStatus)}
              options={Object.entries(APPOINTMENT_STATUS).map(
                ([value, { label }]) => ({ value, label }),
              )}
              value={status}
            />
          </Field>
          <Field className="sm:col-span-6" htmlFor="ap-notes" label="Notes">
            <Textarea
              id="ap-notes"
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              value={notes}
            />
          </Field>
          <DialogFooter className="sm:col-span-6">
            <Button onClick={onClose} type="button" variant="outline">
              Close
            </Button>
            <Button disabled={saving} type="submit">
              {saving && <Loader2 className="size-4 animate-spin" />}
              {appointment ? "Save changes" : "Book appointment"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
