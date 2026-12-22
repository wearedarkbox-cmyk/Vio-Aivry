"use client";

import { type FormEvent, useRef, useState } from "react";
import { toast } from "sonner";

import { Field } from "@/components/agents/fields";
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
  type EmailCampaign,
  emailApi,
  parseRecipients,
  personalise,
} from "./email";

const VARIABLES = [
  { token: "{{first_name}}", label: "First name" },
  { token: "{{name}}", label: "Full name" },
  { token: "{{company}}", label: "Company" },
  { token: "{{email}}", label: "Email" },
];

export function CampaignDialog({
  onClose,
  onSent,
}: {
  onClose: () => void;
  onSent: () => void;
}) {
  const [name, setName] = useState("");
  const [subject, setSubject] = useState("");
  const [recipients, setRecipients] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  const people = parseRecipients(recipients);
  const first = people[0] ?? {
    email: "customer@example.com",
    name: "Asha Menon",
    company: "Menon Interiors",
  };

  function insert(token: string) {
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

  return (
    <Dialog onOpenChange={(open) => !(open || sending) && onClose()} open>
      <DialogContent className="sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>New email campaign</DialogTitle>
          <DialogDescription>
            Each person gets their own copy with their details filled in.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit}>
          <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
            <div className="space-y-4">
              <Field htmlFor="ec-name" label="Campaign name">
                <Input
                  id="ec-name"
                  onChange={(e) => setName(e.target.value)}
                  required
                  value={name}
                />
              </Field>
              <Field
                hint="One person per line: email, name, company"
                htmlFor="ec-to"
                label="Recipients"
              >
                <Textarea
                  className="max-h-48"
                  id="ec-to"
                  onChange={(e) => setRecipients(e.target.value)}
                  placeholder="asha@example.com, Asha Menon, Menon Interiors"
                  required
                  rows={3}
                  value={recipients}
                />
              </Field>
              <Field htmlFor="ec-subject" label="Subject">
                <Input
                  id="ec-subject"
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="An update for {{first_name}}"
                  required
                  value={subject}
                />
              </Field>
              <Field htmlFor="ec-body" label="Email">
                <Textarea
                  className="max-h-72"
                  id="ec-body"
                  onChange={(e) => setBody(e.target.value)}
                  ref={bodyRef}
                  required
                  rows={7}
                  value={body}
                />
              </Field>
              <div>
                <p className="text-sm text-muted-foreground">
                  Add a detail to the email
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
            <div className="min-w-0 rounded-xl bg-muted p-4">
              <p className="text-sm text-muted-foreground">
                {people.length > 0
                  ? `What ${first.name} will see`
                  : "Preview with a sample person"}
              </p>
              <p className="mt-3 font-medium break-words">
                {personalise(subject, first) || "Your subject"}
              </p>
              <p className="mt-2 break-words whitespace-pre-wrap">
                {personalise(body, first) || (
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
