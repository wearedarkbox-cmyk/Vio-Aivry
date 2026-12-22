"use client";

/**
 * Account Menu, adapted from Kokonut UI.
 * The account card grows into its own menu, out of the trigger's rectangle.
 * Changes for Vio: one account, real photo or initials (no outside avatar
 * service), light and dark only, and a normal click to sign out.
 *
 * @author: @dorianbaffier
 * @license: MIT
 * @website: https://kokonutui.com
 */

import {
  animate,
  motion,
  type Transition,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
} from "motion/react";
import Link from "next/link";
import {
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { CaretUpDown, LogOut, Moon, Sun } from "@/components/icons";
import { cn } from "@/lib/utils";

export interface AccountMenuItem {
  label: string;
  icon: ReactNode;
  href: string;
}

export type AccountTheme = "light" | "dark";

interface AccountMenuProps {
  name: string;
  email: string;
  avatarUrl?: string | null;
  /** Plain label in the menu header, such as "Owner". */
  role?: string;
  items: AccountMenuItem[];
  theme: AccountTheme;
  onThemeChange: (theme: AccountTheme) => void;
  onSignOut: () => void;
  labels: {
    open: string;
    signOut: string;
    theme: string;
    light: string;
    dark: string;
  };
  className?: string;
}

const PANEL_W = 288;
const RADIUS = 14;
const SPRING: Transition = { type: "spring", duration: 0.3, bounce: 0 };
const INDICATOR: Transition = { type: "spring", duration: 0.25, bounce: 0 };
const INSTANT: Transition = { duration: 0 };
const EASE_OUT = [0.23, 1, 0.32, 1] as const;
const WHITESPACE = /\s+/;
const ITEM =
  "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-foreground outline-none transition-colors duration-100 focus:bg-muted";

type Phase = "closed" | "open" | "closing";
type Via = "pointer" | "keyboard";

export function initialsOf(name: string) {
  return (
    name
      .trim()
      .split(WHITESPACE)
      // Skip emoji and other parts with no letter or number.
      .filter((part) => /[\p{L}\p{N}]/u.test(part))
      .slice(0, 2)
      .map((part) => part.match(/[\p{L}\p{N}]/u)?.[0] ?? "")
      .join("")
      .toUpperCase() || "U"
  );
}

// A click fired by Enter or Space carries no pointer detail.
const viaOf = (event: MouseEvent): Via =>
  event.detail === 0 ? "keyboard" : "pointer";

function Face({
  name,
  avatarUrl,
  className,
}: {
  name: string;
  avatarUrl?: string | null;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative grid shrink-0 select-none place-items-center overflow-hidden rounded-full bg-primary text-xs font-medium text-primary-foreground",
        className,
      )}
    >
      {initialsOf(name)}
      {avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          alt=""
          className="absolute inset-0 size-full object-cover"
          src={avatarUrl}
        />
      ) : null}
    </span>
  );
}

export default function AccountMenu({
  name,
  email,
  avatarUrl,
  role,
  items,
  theme,
  onThemeChange,
  onSignOut,
  labels,
  className,
}: AccountMenuProps) {
  const uid = useId();
  const menuId = `${uid}-menu`;
  const reduced = useReducedMotion() === true;
  const [phase, setPhase] = useState<Phase>("closed");
  const [instant, setInstant] = useState(false);
  const [openSeq, setOpenSeq] = useState(0);

  const wrapperRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const resume = useRef(false);
  const focusFirst = useRef(false);
  const closeSeq = useRef(0);

  // The panel's visible box. The surface and the content clip to it, so the
  // menu grows out of the trigger with no layout work per frame.
  const w = useMotionValue(0);
  const h = useMotionValue(0);
  const body = useMotionValue(1);
  const outer = useMotionTemplate`inset(0px 0px calc(100% - ${h}px) calc(100% - ${w}px) round ${RADIUS}px)`;
  const inner = useMotionTemplate`inset(1px 1px calc(100% - ${h}px + 1px) calc(100% - ${w}px + 1px) round ${RADIUS - 1}px)`;

  const open = phase === "open";
  const layout = instant ? INSTANT : SPRING;

  const openMenu = (via: Via) => {
    if (phase === "open") {
      return;
    }
    resume.current = phase === "closing";
    focusFirst.current = via === "keyboard";
    closeSeq.current += 1;
    setInstant(via === "keyboard" || reduced);
    setPhase("open");
    setOpenSeq((s) => s + 1);
  };

  const closeMenu = (via: Via, returnFocus: boolean) => {
    if (phase !== "open") {
      return;
    }
    const trigger = triggerRef.current;
    if (returnFocus) {
      trigger?.focus({ preventScroll: true });
    }
    if (via === "keyboard" || reduced || !trigger) {
      setInstant(true);
      setPhase("closed");
      return;
    }
    setInstant(false);
    setPhase("closing");
    closeSeq.current += 1;
    const seq = closeSeq.current;
    animate(body, 0, { duration: 0.12, ease: EASE_OUT });
    animate(w, trigger.offsetWidth, SPRING);
    animate(h, trigger.offsetHeight, SPRING).then(() => {
      if (closeSeq.current === seq) {
        setPhase("closed");
      }
    });
  };

  // Size the clip to the trigger, then spring it out to the menu. A keyboard
  // open skips straight to the end.
  useLayoutEffect(() => {
    const trigger = triggerRef.current;
    const panel = panelRef.current;
    if (openSeq === 0 || !trigger || !panel) {
      return;
    }
    if (instant) {
      w.jump(PANEL_W);
      h.jump(panel.offsetHeight);
      body.jump(1);
    } else {
      if (!resume.current) {
        w.jump(trigger.offsetWidth);
        h.jump(trigger.offsetHeight);
        body.jump(0);
      }
      animate(w, PANEL_W, SPRING);
      animate(h, panel.offsetHeight, SPRING);
      animate(body, 1, { duration: 0.2, delay: 0.05, ease: EASE_OUT });
    }
    const first = panel.querySelector<HTMLElement>("[data-menu-item]");
    const menu = panel.querySelector<HTMLElement>("[role=menu]");
    (focusFirst.current ? first : menu)?.focus({ preventScroll: true });
    // Runs once per open; the values it reads are set in the same update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openSeq]);

  useEffect(() => {
    if (phase !== "open") {
      return;
    }
    const onDown = (event: globalThis.PointerEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) {
        closeMenu("pointer", false);
      }
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" || event.key === "Tab") {
      event.preventDefault();
      closeMenu("keyboard", true);
      return;
    }
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[
      event.key
    ];
    if (step === undefined && event.key !== "Home" && event.key !== "End") {
      return;
    }
    event.preventDefault();
    const list = Array.from(
      panelRef.current?.querySelectorAll<HTMLElement>("[data-menu-item]") ?? [],
    );
    const at = list.indexOf(document.activeElement as HTMLElement);
    let next = event.key === "End" ? list.length - 1 : 0;
    if (step !== undefined) {
      next =
        at < 0
          ? step > 0
            ? 0
            : list.length - 1
          : (at + step + list.length) % list.length;
    }
    list[next]?.focus({ preventScroll: true });
  };

  // Hovering an item focuses it, so pointer and keyboard share one highlight.
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse") {
      return;
    }
    const item = (event.target as HTMLElement).closest<HTMLElement>(
      "[data-menu-item]",
    );
    if (item && document.activeElement !== item) {
      item.focus({ preventScroll: true });
    }
  };

  /** Photo, name and email. Shared layout ids carry them into the menu. */
  const identity = (shared: boolean, stacked: boolean) => (
    <span
      className={cn(
        "flex min-w-0",
        stacked ? "flex-col items-start gap-3" : "items-center gap-2.5",
      )}
    >
      <motion.span
        className={cn("relative z-20 block shrink-0", !shared && "invisible")}
        key={shared ? "face-shared" : "face-static"}
        layoutDependency={phase}
        layoutId={shared ? `${uid}-face` : undefined}
        transition={layout}
      >
        <Face
          avatarUrl={avatarUrl}
          className={stacked ? "size-11" : "size-8"}
          name={name}
        />
      </motion.span>
      <span
        className={cn(
          "min-w-0 max-w-full flex-col text-left",
          stacked ? "flex" : "hidden lg:flex",
        )}
      >
        <span
          className={cn(
            "block truncate text-sm leading-5 font-medium text-foreground",
            !shared && "invisible",
          )}
        >
          {name}
        </span>
        {stacked ? (
          <span className="block truncate text-xs leading-5 text-muted-foreground">
            {email}
          </span>
        ) : null}
      </span>
    </span>
  );

  return (
    <div
      className={cn(
        "relative isolate inline-block",
        phase !== "closed" && "z-50",
        className,
      )}
      ref={wrapperRef}
    >
      <button
        aria-controls={open ? menuId : undefined}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={labels.open}
        className="flex h-11 min-w-11 items-center gap-2 rounded-xl px-1.5 text-left transition-colors duration-150 hover:bg-secondary lg:max-w-52 lg:pr-2.5"
        onClick={(event) => openMenu(viaOf(event))}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            openMenu("keyboard");
          }
        }}
        ref={triggerRef}
        type="button"
      >
        {identity(!open, false)}
        <CaretUpDown
          aria-hidden="true"
          className={cn(
            "hidden size-4 shrink-0 text-muted-foreground transition-opacity duration-150 lg:block",
            phase !== "closed" && "opacity-0",
          )}
        />
      </button>

      {phase === "closed" ? null : (
        <div
          className="pointer-events-none absolute top-0 right-0 z-10"
          style={{ width: PANEL_W }}
        >
          <div
            aria-hidden="true"
            className="absolute inset-0 [filter:drop-shadow(0_10px_20px_var(--menu-shadow))]"
          >
            <motion.div
              className="absolute inset-0 bg-border"
              style={{ clipPath: outer }}
            />
            <motion.div
              className="absolute inset-0 bg-popover"
              style={{ clipPath: inner }}
            />
          </div>
          <motion.div
            className={cn("relative", open && "pointer-events-auto")}
            onKeyDown={onKeyDown}
            onPointerMove={onPointerMove}
            style={{ clipPath: inner }}
          >
            <div className="p-1.5" ref={panelRef} style={{ width: PANEL_W }}>
              <div className="flex items-start justify-between gap-3 px-3 pt-3 pb-3.5">
                {identity(open, true)}
                {role ? (
                  <motion.span
                    className="shrink-0 pt-0.5 text-xs text-muted-foreground"
                    style={{ opacity: body }}
                  >
                    {role}
                  </motion.span>
                ) : null}
              </div>
              <motion.div
                aria-label={name}
                className="outline-none"
                id={menuId}
                role="menu"
                style={{ opacity: body }}
                tabIndex={-1}
              >
                {items.map((item) => (
                  <Link
                    className={ITEM}
                    data-menu-item=""
                    href={item.href}
                    key={item.href}
                    onClick={(event) => closeMenu(viaOf(event), false)}
                    role="menuitem"
                    tabIndex={-1}
                  >
                    <span className="text-muted-foreground">{item.icon}</span>
                    {item.label}
                  </Link>
                ))}
                <div
                  aria-label={labels.theme}
                  className="flex items-center justify-between py-1 pr-1.5 pl-3"
                  role="group"
                >
                  <span className="text-sm text-muted-foreground">
                    {labels.theme}
                  </span>
                  <span className="flex rounded-lg bg-secondary p-0.5">
                    {(["light", "dark"] as const).map((id) => {
                      const Icon = id === "light" ? Sun : Moon;
                      return (
                        <button
                          aria-checked={theme === id}
                          aria-label={labels[id]}
                          className="relative grid h-8 w-10 place-items-center rounded-md text-muted-foreground transition-colors duration-150 hover:text-foreground aria-checked:text-foreground"
                          data-menu-item=""
                          key={id}
                          onClick={() => onThemeChange(id)}
                          role="menuitemradio"
                          tabIndex={-1}
                          type="button"
                        >
                          {theme === id ? (
                            <motion.span
                              className="absolute inset-0 rounded-md bg-card"
                              layoutId={`${uid}-theme`}
                              transition={reduced ? INSTANT : INDICATOR}
                            />
                          ) : null}
                          <Icon className="relative size-4" />
                        </button>
                      );
                    })}
                  </span>
                </div>
                <hr className="mx-3 my-1.5 border-border" />
                <button
                  className={ITEM}
                  data-menu-item=""
                  onClick={(event) => {
                    closeMenu(viaOf(event), true);
                    onSignOut();
                  }}
                  role="menuitem"
                  tabIndex={-1}
                  type="button"
                >
                  <LogOut className="size-4.5 text-muted-foreground" />
                  {labels.signOut}
                </button>
              </motion.div>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
