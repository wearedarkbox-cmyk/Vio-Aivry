"use client";

import { Check, Moon, Sun } from "@/components/icons";

import { useTheme } from "@/hooks/use-theme";
import { MODES, THEMES, type Mode } from "@/lib/themes";
import { cn } from "@/lib/utils";
import { useTranslations } from "next-intl";
import { SettingsPanelHead } from "./settings-panel-head";

/**
 * Appearance panel — light/dark mode + accent-color picker.
 *
 * Two independent controls: a mode toggle (light / dark) and the
 * accent grid. Either applies + persists immediately. No save button:
 * each change is a single attribute swap on <html>, there's nothing
 * to roll back.
 *
 * Persistence: localStorage only (device-scoped). The boot script in
 * layout.tsx replays both choices before first paint on subsequent
 * loads.
 */
export function AppearancePanel() {
  const { theme, setTheme, mode, setMode } = useTheme();
  const t = useTranslations("Settings.appearance");

  return (
    <section className="max-w-3xl">
      <SettingsPanelHead title={t("title")} description={t("description")} />

      <div className="space-y-4">
        <h3 className="text-base font-medium">{t("mode")}</h3>

        <div
          role="radiogroup"
          aria-label="Color mode"
          className="grid max-w-md grid-cols-2 gap-3"
        >
          {MODES.map((m) => (
            <ModeCard
              key={m}
              mode={m}
              isActive={m === mode}
              onPick={() => setMode(m)}
            />
          ))}
        </div>
      </div>

      <div className="mt-8 space-y-4">
        <h3 className="text-base font-medium">{t("accentColor")}</h3>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {THEMES.map((tObj) => (
            <ThemeCard
              key={tObj.id}
              name={tObj.name}
              tagline={tObj.tagline}
              swatch={tObj.swatch}
              isActive={tObj.id === theme}
              onPick={() => setTheme(tObj.id)}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

const CARD =
  "flex items-center gap-4 rounded-2xl p-5 text-left transition-colors duration-150";

function ModeCard({
  mode,
  isActive,
  onPick,
}: {
  mode: Mode;
  isActive: boolean;
  onPick: () => void;
}) {
  const t = useTranslations("Settings.appearance");
  const Icon = mode === "light" ? Sun : Moon;
  return (
    <button
      type="button"
      role="radio"
      onClick={onPick}
      aria-checked={isActive}
      aria-label={t("useMode", { mode })}
      className={cn(
        CARD,
        isActive
          ? "bg-primary-soft ring-2 ring-primary"
          : "bg-card hover:bg-card-2",
      )}
    >
      <Icon className="size-5 text-primary" />
      <span className="flex-1 text-base capitalize">{mode}</span>
      {isActive ? <Check className="size-5 text-primary" /> : null}
    </button>
  );
}

function ThemeCard({
  name,
  tagline,
  swatch,
  isActive,
  onPick,
}: {
  name: string;
  tagline: string;
  swatch: string;
  isActive: boolean;
  onPick: () => void;
}) {
  const t = useTranslations("Settings.appearance");
  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={isActive}
      aria-label={t("useTheme", { name })}
      className={cn(
        CARD,
        isActive
          ? "bg-primary-soft ring-2 ring-primary"
          : "bg-card hover:bg-card-2",
      )}
    >
      <span
        aria-hidden="true"
        className="size-10 shrink-0 rounded-lg"
        style={{ background: swatch }}
      />
      <span className="min-w-0 flex-1">
        <span className="block text-base">{name}</span>
        <span className="block text-sm text-muted-foreground">{tagline}</span>
      </span>
      {isActive ? <Check className="size-5 shrink-0 text-primary" /> : null}
    </button>
  );
}
