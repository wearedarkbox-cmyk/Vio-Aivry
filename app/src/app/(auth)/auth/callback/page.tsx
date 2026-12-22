"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { AuthHeading, authErrorText } from "@/components/auth/auth-frame";
import { Loader2 } from "@/components/icons";
import { buttonVariants } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

/** Only follow links back into this app. */
function safeNext(value: string | null): string {
  return value && value.startsWith("/") && !value.startsWith("//")
    ? value
    : "/reset-password";
}

/**
 * Landing page of the links Supabase sends by email. Swaps the code for
 * a session, then carries on to `next` (the new-password page unless
 * the link says otherwise).
 */
export default function AuthCallbackPage() {
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    // A code can be used once, so never run this twice.
    if (started.current) return;
    started.current = true;

    async function finish() {
      const params = new URLSearchParams(window.location.search);
      const next = safeNext(params.get("next"));
      const code = params.get("code");
      const hash = window.location.hash;

      if (!code && hash.includes("access_token")) {
        window.location.href = next + hash;
        return;
      }
      const { auth } = createClient();
      let problem = "No verification code or session found in link.";
      if (code) {
        const { error } = await auth.exchangeCodeForSession(code);
        if (!error) {
          window.location.href = next;
          return;
        }
        problem = error.message;
      }
      // The client may have exchanged the code already.
      const { data } = await auth.getSession();
      if (data.session) window.location.href = next;
      else setError(problem);
    }

    finish().catch((err) => setError(authErrorText(err)));
  }, []);

  if (!error) {
    return (
      <p
        className="flex items-center gap-3 text-base text-muted-foreground"
        role="status"
      >
        <Loader2 className="size-5 animate-spin" />
        Checking your link…
      </p>
    );
  }
  return (
    <>
      <AuthHeading title="This link didn't work">{error}</AuthHeading>
      <div className="flex flex-col gap-2">
        <Link
          className={buttonVariants({ className: "h-11 w-full" })}
          href="/forgot-password"
        >
          Send a new link
        </Link>
        <Link
          className={buttonVariants({
            className: "h-11 w-full",
            variant: "outline",
          })}
          href="/login"
        >
          Back to sign in
        </Link>
      </div>
    </>
  );
}
