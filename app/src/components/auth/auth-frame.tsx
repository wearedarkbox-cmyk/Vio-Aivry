import type { ReactNode } from "react";

/** The Vio mark, drawn from the logo so it can sit large and flat. */
function Mark({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 354 381">
      <mask id="vio-mark">
        <path d="M172 0A173 173 0 1 0 172 345V381C282 379 354 270 354 181C354 82 272 0 172 0Z" fill="#fff" />
        <path
          d="M117 131L179 239L318 -1"
          fill="none"
          stroke="#000"
          strokeLinejoin="round"
          strokeLinecap="round"
          strokeWidth="60"
        />
      </mask>
      <rect fill="currentColor" height="381" mask="url(#vio-mark)" width="354" />
    </svg>
  );
}

/** Shared frame of the signed-out screens: brand band beside the form. */
export function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh bg-background lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className="relative isolate flex flex-col justify-between overflow-hidden bg-sidebar px-6 py-5 text-sidebar-foreground sm:px-10 lg:px-14 lg:py-12">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          alt="Vio"
          className="h-9 w-auto self-start brightness-0 invert lg:h-11"
          height={382}
          src="/logo.png"
          width={855}
        />
        <p className="hidden max-w-[13ch] text-5xl leading-[1.08] font-light tracking-tight text-balance text-white lg:block xl:text-6xl">
          Every WhatsApp chat, answered by your team.
        </p>
        <Mark className="absolute -right-24 -bottom-24 -z-10 hidden h-[62%] text-[var(--brand-mark,var(--sidebar-accent))] lg:block" />
      </div>
      <main className="relative flex flex-col items-center justify-between px-5 py-10 sm:px-10 sm:py-14 lg:justify-center">
        <div className="w-full max-w-sm">{children}</div>
        <p className="mt-10 w-full text-center text-xs text-muted-foreground lg:absolute lg:right-8 lg:bottom-6 lg:mt-0 lg:w-auto lg:text-right">
          Product of Aivry, a brand of Adzura Media (OPC) Private Limited
        </p>
      </main>
    </div>
  );
}

export function AuthHeading({
  title,
  children,
}: {
  title: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="mb-8">
      <h1 className="page-title text-balance">{title}</h1>
      {children ? (
        <p className="mt-2 text-base text-pretty text-muted-foreground">
          {children}
        </p>
      ) : null}
    </div>
  );
}

export function AuthError({ children }: { children: ReactNode }) {
  return (
    <p
      className="rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-400"
      role="alert"
    >
      {children}
    </p>
  );
}

/** Turns the browser's bare network error into something a person can act on. */
export function authErrorText(error: unknown): string {
  if (!(error instanceof Error)) return "An unexpected error occurred.";
  return error.message === "Failed to fetch"
    ? "Could not connect to Supabase server. Please verify NEXT_PUBLIC_SUPABASE_URL in .env.local."
    : error.message;
}
