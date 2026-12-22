"use client";

import { type FormEvent, useState } from "react";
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

import { type EmailConversation, emailApi } from "./email";

/** Puts a pretend customer email through the real email service. */
export function TestEmailDialog({
  onClose,
  onReceived,
}: {
  onClose: () => void;
  onReceived: (c: EmailConversation) => void;
}) {
  const [from, setFrom] = useState("");
  const [name, setName] = useState("");
  const [subject, setSubject] = useState("Question about your prices");
  const [body, setBody] = useState(
    "Hello,\n\nCould you send me your price list, and tell me how soon you deliver?\n\nThank you",
  );
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const data = await emailApi<{
      status?: string;
      error?: string;
      conversation?: EmailConversation;
    }>("conversations/simulate", {
      from: from.trim(),
      name: name.trim(),
      subject: subject.trim(),
      body: body.trim(),
    });
    setBusy(false);
    if (!data) return;
    if (data.status === "success" && data.conversation) {
      toast.success("Test email received");
      onReceived(data.conversation);
    } else toast.error(data.error || "The test email didn't go through");
  }

  return (
    <Dialog onOpenChange={(open) => !open && onClose()} open>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Try it with a test email</DialogTitle>
          <DialogDescription>
            This arrives as if a customer wrote it. If the agent is on, its
            reply really goes out by email, so use an address you own.
          </DialogDescription>
        </DialogHeader>
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={submit}>
          <Field htmlFor="te-from" label="Your email address">
            <Input
              id="te-from"
              onChange={(e) => setFrom(e.target.value)}
              required
              type="email"
              value={from}
            />
          </Field>
          <Field htmlFor="te-name" label="Customer name">
            <Input
              id="te-name"
              onChange={(e) => setName(e.target.value)}
              required
              value={name}
            />
          </Field>
          <Field className="sm:col-span-2" htmlFor="te-subject" label="Subject">
            <Input
              id="te-subject"
              onChange={(e) => setSubject(e.target.value)}
              required
              value={subject}
            />
          </Field>
          <Field className="sm:col-span-2" htmlFor="te-body" label="Email">
            <Textarea
              id="te-body"
              onChange={(e) => setBody(e.target.value)}
              required
              rows={6}
              value={body}
            />
          </Field>
          <DialogFooter className="sm:col-span-2">
            <Button onClick={onClose} type="button" variant="outline">
              Cancel
            </Button>
            <Button disabled={busy} type="submit">
              {busy && <Loader2 className="size-4 animate-spin" />}
              Receive test email
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
