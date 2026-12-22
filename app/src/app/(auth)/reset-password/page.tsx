"use client";

import Link from "next/link";
import { useState } from "react";

import {
  AuthError,
  AuthHeading,
  authErrorText,
} from "@/components/auth/auth-frame";
import { PasswordInput } from "@/components/auth/password-input";
import { ArrowLeft } from "@/components/icons";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { createClient } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setSaving(true);
    try {
      const { auth } = createClient();
      const code = new URLSearchParams(window.location.search).get("code");
      if (code) await auth.exchangeCodeForSession(code);
      const { error } = await auth.updateUser({ password });
      if (error) throw error;
      setDone(true);
      setTimeout(() => {
        window.location.href = "/login";
      }, 2000);
    } catch (err) {
      setError(authErrorText(err));
      setSaving(false);
    }
  }

  if (done) {
    return (
      <>
        <AuthHeading title="Password changed">
          Taking you to the sign-in page.
        </AuthHeading>
        <Link
          className={buttonVariants({ className: "h-11 w-full" })}
          href="/login"
        >
          Go to sign in
        </Link>
      </>
    );
  }

  return (
    <>
      <AuthHeading title="Set a new password">
        Use at least 6 characters.
      </AuthHeading>
      <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
        {error ? <AuthError>{error}</AuthError> : null}
        <div className="flex flex-col gap-2">
          <Label htmlFor="password">New password</Label>
          <PasswordInput
            autoComplete="new-password"
            className="h-11"
            id="password"
            onChange={(e) => setPassword(e.target.value)}
            required
            value={password}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="confirmPassword">Confirm new password</Label>
          <PasswordInput
            autoComplete="new-password"
            className="h-11"
            id="confirmPassword"
            onChange={(e) => setConfirm(e.target.value)}
            required
            value={confirm}
          />
        </div>
        <Button className="mt-1 h-11 w-full" disabled={saving} type="submit">
          {saving ? "Saving…" : "Save new password"}
        </Button>
      </form>
      <Link
        className="mt-8 inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground"
        href="/login"
      >
        <ArrowLeft className="size-4.5" />
        Back to sign in
      </Link>
    </>
  );
}
