"use client";

import { formatDistanceToNow } from "date-fns";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import { Field } from "@/components/agents/fields";
import { PasswordInput } from "@/components/auth/password-input";
import { Loader2 } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const PATH = "/api/whatsapp/config/app-secret";

interface SecretStatus {
  saved?: boolean;
  server_secret?: boolean;
  migration_required?: boolean;
  accepted_at?: string | null;
  rejected_at?: string | null;
  rejected_reason?: string | null;
}

const ago = (iso: string) =>
  formatDistanceToNow(new Date(iso), { addSuffix: true });

function describe(s: SecretStatus) {
  if (s.migration_required)
    return "The database needs an app_secret column on whatsapp_config before a secret can be saved here.";
  if (s.saved) return "Saved. Every message from Meta is checked against it.";
  if (s.server_secret)
    return "Set on the server (META_APP_SECRET). You can also save one here.";
  return "Not set yet. Once saved, Vio checks that each message really comes from Meta.";
}

/** The secret Meta signs its webhook messages with. */
export function AppSecretCard() {
  const [status, setStatus] = useState<
    SecretStatus | "denied" | "error" | null
  >(null);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [mismatch, setMismatch] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(PATH, { cache: "no-store" });
      setStatus(res.ok ? await res.json() : "denied");
    } catch {
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(skipCheck: boolean) {
    const secret = value.trim();
    setError(null);
    setMismatch(false);
    if (!/^[0-9a-f]{32}$/i.test(secret)) {
      setError(
        "That doesn't look like an app secret. It is 32 characters, using 0 to 9 and a to f.",
      );
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(PATH, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ app_secret: secret, skip_check: skipCheck }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Couldn't save the app secret.");
        setMismatch(Boolean(data.mismatch));
        return;
      }
      setValue("");
      toast.success(
        data.checked === "ok"
          ? "App secret checked with Meta and saved"
          : "App secret saved",
      );
      await load();
    } catch {
      setError("Couldn't save the app secret. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setConfirming(false);
    setBusy(true);
    try {
      const res = await fetch(PATH, { method: "DELETE" });
      if (res.ok) {
        toast.success("App secret removed");
        await load();
      } else toast.error("Couldn't remove the app secret");
    } catch {
      toast.error("Couldn't remove the app secret");
    } finally {
      setBusy(false);
    }
  }

  const info = status && typeof status === "object" ? status : null;
  const rejected =
    info?.rejected_at &&
    (!info.accepted_at ||
      new Date(info.rejected_at) > new Date(info.accepted_at));

  return (
    <Card>
      <CardHeader>
        <CardTitle>Meta app secret</CardTitle>
        <CardDescription>
          In your Meta app, open App settings, then Basic, and choose Show next
          to App secret. This is not the access token.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="text-sm" role="status">
          {status === null && "Checking"}
          {status === "denied" && "Only workspace admins can manage this."}
          {status === "error" && "Couldn't check the app secret."}
          {info && describe(info)}
          {info && rejected && (
            <p className="mt-1 text-destructive">
              Last message turned away {ago(info.rejected_at!)}:{" "}
              {info.rejected_reason || "the signature didn't match"}
            </p>
          )}
          {info?.accepted_at && !rejected && (
            <p className="mt-1 text-muted-foreground">
              Last signed message accepted {ago(info.accepted_at)}
            </p>
          )}
        </div>
        {info && (
          <>
            <Field htmlFor="app-secret" label="App secret">
              <PasswordInput
                aria-describedby={error ? "app-secret-error" : undefined}
                aria-invalid={error ? true : undefined}
                autoComplete="off"
                id="app-secret"
                noun="secret"
                onChange={(e) => setValue(e.target.value)}
                placeholder="32 characters"
                value={value}
              />
            </Field>
            {error && (
              <div
                className="text-sm text-destructive"
                id="app-secret-error"
                role="alert"
              >
                {error}
                {mismatch && (
                  <Button
                    className="mt-2 block"
                    disabled={busy}
                    onClick={() => save(true)}
                    size="sm"
                    type="button"
                    variant="outline"
                  >
                    Save anyway, without checking
                  </Button>
                )}
              </div>
            )}
            <div className="flex gap-2">
              <Button
                disabled={busy || !value.trim()}
                onClick={() => save(false)}
                type="button"
              >
                {busy && <Loader2 className="size-4 animate-spin" />}
                Save app secret
              </Button>
              {info.saved && (
                <Button
                  disabled={busy}
                  onClick={() => setConfirming(true)}
                  type="button"
                  variant="outline"
                >
                  Remove
                </Button>
              )}
            </div>
          </>
        )}
      </CardContent>
      <Dialog onOpenChange={setConfirming} open={confirming}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Remove the app secret?</DialogTitle>
            <DialogDescription>
              Vio will stop checking messages against the secret saved here.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setConfirming(false)} variant="outline">
              Keep it
            </Button>
            <Button onClick={remove} variant="destructive">
              Remove
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
