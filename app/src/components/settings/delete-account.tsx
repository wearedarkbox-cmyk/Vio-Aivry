"use client";

import { useState } from "react";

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
import { Panel, PanelHeader } from "@/components/ui/panel";
import { createClient } from "@/lib/supabase/client";

export function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function change(next: boolean) {
    if (busy) return;
    setOpen(next);
    setTyped("");
    setError(null);
  }

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      const supabase = createClient();
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      const res = await fetch("/api/user/delete-account", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      const result = await res.json();
      if (!res.ok)
        throw new Error(result.error || "Couldn't delete the account");
      await supabase.auth.signOut({ scope: "local" }).catch(() => {});
      localStorage.clear();
      sessionStorage.clear();
      window.location.href = "/login";
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't delete the account");
      setBusy(false);
    }
  }

  return (
    <Panel className="mt-4">
      <PanelHeader
        action={
          <Button onClick={() => change(true)} variant="destructive">
            Delete account
          </Button>
        }
        className="max-sm:flex-col"
        description="Removes your login and profile and signs you out everywhere. This can't be undone."
        title="Delete your account"
      />
      <Dialog onOpenChange={change} open={open}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete your account for good?</DialogTitle>
            <DialogDescription>
              Your profile, personal settings and team membership will be
              deleted. Nobody can bring them back.
            </DialogDescription>
          </DialogHeader>
          <Field htmlFor="delete-confirm" label="Type DELETE to confirm">
            <Input
              autoComplete="off"
              id="delete-confirm"
              onChange={(e) => setTyped(e.target.value)}
              value={typed}
            />
          </Field>
          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button
              disabled={busy}
              onClick={() => change(false)}
              variant="outline"
            >
              Keep my account
            </Button>
            <Button
              disabled={busy || typed.trim() !== "DELETE"}
              onClick={remove}
              variant="destructive"
            >
              {busy && <Loader2 className="size-4 animate-spin" />}
              Delete account
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Panel>
  );
}
