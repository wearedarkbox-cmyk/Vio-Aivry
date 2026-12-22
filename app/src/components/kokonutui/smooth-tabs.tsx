"use client";

/**
 * Swipe Tabs, adapted from Kokonut UI.
 * The labels are drawn twice; the active copy is clipped to the indicator, so
 * each label has the right colour at every point of the slide. Changes for
 * Vio: only the tab rail is used, because the panels hold forms and text that
 * people select, and the rail scrolls sideways when it runs out of room.
 *
 * @author: @dorianbaffier
 * @license: MIT
 * @website: https://kokonutui.com
 */

import {
  type KeyboardEvent,
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
} from "react";
import type { AppIcon } from "@/components/icons";
import { cn } from "@/lib/utils";

export interface SmoothTabItem {
  id: string;
  title: string;
  icon?: AppIcon;
  count?: number;
}

interface SmoothTabsProps {
  items: SmoothTabItem[];
  value: string;
  onChange: (id: string) => void;
  /** Accessible name for the tab list. */
  label: string;
  /** Id of the panel the tabs control. */
  panelId?: string;
  className?: string;
}

const NAV: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 };

export function SmoothTabs({
  items,
  value,
  onChange,
  label,
  panelId,
  className,
}: SmoothTabsProps) {
  const uid = useId();
  const railRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef(new Map<string, HTMLButtonElement>());
  const settled = useRef(false);

  const paint = useCallback(() => {
    const rail = railRef.current;
    const overlay = overlayRef.current;
    const tab = tabRefs.current.get(value);
    if (!rail || !overlay || !tab) {
      return;
    }
    const right = rail.offsetWidth - tab.offsetLeft - tab.offsetWidth;
    overlay.style.clipPath = `inset(4px ${right}px 4px ${tab.offsetLeft}px round 7px)`;
    // No slide on the first paint: the indicator starts where it belongs.
    if (!settled.current) {
      settled.current = true;
      overlay.style.transition = "none";
      requestAnimationFrame(() => {
        overlay.style.transition = "";
      });
    }
  }, [value]);

  useLayoutEffect(() => {
    paint();
    const rail = railRef.current;
    if (!rail) {
      return;
    }
    const observer = new ResizeObserver(paint);
    observer.observe(rail);
    const tab = tabRefs.current.get(value);
    const box = rail.parentElement;
    if (tab && box && box.scrollWidth > box.clientWidth) {
      box.scrollTo({
        left: tab.offsetLeft - box.clientWidth / 2 + tab.offsetWidth / 2,
      });
    }
    return () => observer.disconnect();
  }, [paint, value, items]);

  const onKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    let next: number | undefined;
    if (NAV[event.key]) {
      next = (index + NAV[event.key] + items.length) % items.length;
    } else if (event.key === "Home") {
      next = 0;
    } else if (event.key === "End") {
      next = items.length - 1;
    }
    if (next === undefined) {
      return;
    }
    event.preventDefault();
    const item = items[next];
    onChange(item.id);
    tabRefs.current.get(item.id)?.focus();
  };

  const content = (item: SmoothTabItem) => {
    const Icon = item.icon;
    return (
      <>
        {Icon ? <Icon aria-hidden="true" className="size-4.5" /> : null}
        <span className="whitespace-nowrap">{item.title}</span>
        {item.count ? (
          <span className="tabular-nums opacity-75">{item.count}</span>
        ) : null}
      </>
    );
  };

  return (
    <div className={cn("no-scrollbar max-w-full overflow-x-auto", className)}>
      <div
        aria-label={label}
        className="relative inline-flex rounded-xl bg-secondary p-1"
        ref={railRef}
        role="tablist"
      >
        {items.map((item, i) => (
          <button
            aria-controls={panelId}
            aria-selected={item.id === value}
            className="relative flex h-9 shrink-0 items-center gap-2 rounded-[7px] px-3.5 text-sm font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:-outline-offset-2"
            id={`${uid}-${item.id}`}
            key={item.id}
            onClick={() => onChange(item.id)}
            onKeyDown={(event) => onKeyDown(event, i)}
            ref={(el) => {
              if (el) {
                tabRefs.current.set(item.id, el);
              } else {
                tabRefs.current.delete(item.id);
              }
            }}
            role="tab"
            tabIndex={item.id === value ? 0 : -1}
            type="button"
          >
            {content(item)}
          </button>
        ))}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex bg-card p-1 transition-[clip-path] duration-250 ease-out motion-reduce:transition-none"
          ref={overlayRef}
          style={{ clipPath: "inset(0 100% 0 0)" }}
        >
          {items.map((item) => (
            <span
              className="flex h-9 shrink-0 items-center gap-2 px-3.5 text-sm font-medium text-foreground"
              key={item.id}
            >
              {content(item)}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
