"use client";

import { useState, type ComponentProps } from "react";

import { Eye, EyeOff } from "@/components/icons";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** A password or key field with a show and hide button. */
export function PasswordInput({
  className,
  noun = "password",
  ...props
}: Omit<ComponentProps<typeof Input>, "type"> & { noun?: string }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <Input
        {...props}
        className={cn("pr-11", className)}
        type={shown ? "text" : "password"}
      />
      <button
        aria-label={shown ? `Hide ${noun}` : `Show ${noun}`}
        aria-pressed={shown}
        className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-lg text-muted-foreground transition-colors duration-150 hover:text-foreground"
        onClick={() => setShown((v) => !v)}
        type="button"
      >
        {shown ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
      </button>
    </div>
  );
}
