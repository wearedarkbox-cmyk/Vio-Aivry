"use client";

import { useId, type ReactNode } from "react";

import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { Option, OptionGroup } from "@/lib/ai/providers";
import { cn } from "@/lib/utils";

/** A label, its control and an optional hint. */
export function Field({
  label,
  htmlFor,
  hint,
  aside,
  className,
  children,
}: {
  label: ReactNode;
  htmlFor?: string;
  hint?: ReactNode;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("min-w-0 space-y-2", className)}>
      <div className="flex min-h-5 items-center justify-between gap-3">
        <Label htmlFor={htmlFor}>{label}</Label>
        {aside}
      </div>
      {children}
      {hint ? <p className="text-sm text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/** A select that takes flat options or labelled groups. */
export function PickList({
  id,
  value,
  onChange,
  options,
  groups,
  disabled,
  placeholder,
  label,
}: {
  id: string;
  /** Only when no visible label points at this control. */
  label?: string;
  value: string;
  onChange: (value: string) => void;
  options?: Option[];
  groups?: OptionGroup[];
  disabled?: boolean;
  placeholder?: string;
}) {
  const all = groups ? groups.flatMap((g) => g.options) : (options ?? []);
  return (
    <Select
      disabled={disabled}
      items={all}
      onValueChange={(v) => onChange(v ?? "")}
      value={value}
    >
      <SelectTrigger aria-label={label} className="w-full" id={id}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent className="max-h-80">
        {groups
          ? groups.map((g) => (
              <SelectGroup key={g.label}>
                <SelectLabel>{g.label}</SelectLabel>
                {g.options.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            ))
          : all.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
      </SelectContent>
    </Select>
  );
}

/** One of several choices, each with a line saying what it does. */
export function ChoiceGrid({
  label,
  value,
  onChange,
  options,
  disabled,
  className,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string; hint: string }[];
  disabled?: boolean;
  className?: string;
}) {
  return (
    <div
      aria-label={label}
      className={cn("grid gap-2 sm:grid-cols-2", className)}
      role="group"
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            aria-pressed={on}
            className={cn(
              "rounded-xl p-4 text-left transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60",
              on
                ? "bg-primary-soft ring-1 ring-primary"
                : "bg-muted hover:bg-secondary",
            )}
            disabled={disabled}
            key={o.value}
            onClick={() => onChange(o.value)}
            type="button"
          >
            <span className="block font-medium">{o.label}</span>
            <span className="mt-0.5 block text-sm text-muted-foreground">
              {o.hint}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** A small set of exclusive choices in one row. */
export function Segments<T extends string | number>({
  label,
  value,
  onChange,
  options,
  disabled,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
  disabled?: boolean;
}) {
  return (
    <div
      aria-label={label}
      className="inline-flex max-w-full rounded-lg bg-muted p-1"
      role="group"
    >
      {options.map((o) => (
        <button
          aria-pressed={o.value === value}
          className="h-8 min-w-0 truncate rounded-md px-3 text-sm text-muted-foreground transition-colors duration-150 hover:text-foreground disabled:opacity-60 aria-pressed:bg-card aria-pressed:font-medium aria-pressed:text-foreground"
          disabled={disabled}
          key={String(o.value)}
          onClick={() => onChange(o.value)}
          type="button"
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** A setting that is on or off. */
export function ToggleRow({
  title,
  hint,
  checked,
  onChange,
  disabled,
}: {
  title: string;
  hint?: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-6 py-4 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <p className="font-medium" id={id}>
          {title}
        </p>
        {hint ? (
          <p className="mt-0.5 max-w-[60ch] text-sm text-muted-foreground">
            {hint}
          </p>
        ) : null}
      </div>
      <Switch
        aria-labelledby={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onChange}
      />
    </div>
  );
}
