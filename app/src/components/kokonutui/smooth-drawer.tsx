"use client";

/**
 * Smooth Drawer, adapted from Kokonut UI (built on Vaul).
 * A sheet that follows the finger and can be flicked away. Changes for Vio: a
 * plain container, used for the phone menu (from the left) and for contact
 * details and filters on a phone (from the bottom).
 *
 * @author: @dorianbaffier
 * @license: MIT
 * @website: https://kokonutui.com
 */

import type { ReactNode } from "react";
import { Drawer } from "vaul";
import { cn } from "@/lib/utils";

interface SmoothDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Read out by screen readers; shown when `showTitle` is set. */
  title: string;
  showTitle?: boolean;
  side?: "bottom" | "left";
  className?: string;
  children: ReactNode;
}

export function SmoothDrawer({
  open,
  onOpenChange,
  title,
  showTitle = false,
  side = "bottom",
  className,
  children,
}: SmoothDrawerProps) {
  return (
    <Drawer.Root direction={side} onOpenChange={onOpenChange} open={open}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-(--scrim)" />
        <Drawer.Content
          aria-describedby={undefined}
          className={cn(
            "fixed z-50 flex flex-col outline-none",
            side === "bottom"
              ? "inset-x-0 bottom-0 max-h-[88dvh] rounded-t-2xl bg-popover pb-[env(safe-area-inset-bottom)] text-popover-foreground"
              : "inset-y-0 left-0 w-72 max-w-[86vw] bg-sidebar text-sidebar-foreground",
            className,
          )}
        >
          {side === "bottom" ? (
            <div
              aria-hidden="true"
              className="flex h-6 shrink-0 items-center justify-center"
            >
              <span className="h-1 w-9 rounded-full bg-input" />
            </div>
          ) : null}
          <Drawer.Title
            className={
              showTitle
                ? "px-5 pt-1 pb-3 text-xl font-medium tracking-[-0.01em]"
                : "sr-only"
            }
          >
            {title}
          </Drawer.Title>
          {children}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
