"use client";

import { type ReactNode, type SyntheticEvent, useId, useRef } from "react";
import { cn } from "@/lib/cn";

/**
 * Dropdown menu on the native popover API: it renders in the top layer (never
 * clipped by a scrolling table), closes on outside click and Esc, and returns
 * focus to its button.
 */
export function Menu({
  trigger,
  triggerLabel,
  triggerClassName,
  width = 224,
  children,
}: {
  trigger: ReactNode;
  /** Accessible name when the trigger has no visible text. */
  triggerLabel?: string;
  triggerClassName: string;
  width?: number;
  children: ReactNode;
}) {
  const id = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const place = () => {
    const button = buttonRef.current;
    const pop = popoverRef.current;
    if (!button || !pop) return;
    const rect = button.getBoundingClientRect();
    const margin = 8;
    const left = Math.min(Math.max(margin, rect.right - width), window.innerWidth - width - margin);
    const below = rect.bottom + 4;
    const height = pop.offsetHeight;
    const top = below + height > window.innerHeight - margin && rect.top - height - 4 > margin ? rect.top - height - 4 : below;
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        popoverTarget={id}
        aria-label={triggerLabel}
        aria-haspopup="menu"
        className={triggerClassName}
      >
        {trigger}
      </button>
      <div
        ref={popoverRef}
        id={id}
        popover="auto"
        role="menu"
        style={{ width }}
        onToggle={(e) => {
          if (e.newState === "open") place();
        }}
        className={cn(
          "fixed inset-auto m-0 rounded-md border border-gray-200 bg-white p-1.5 text-left text-gray-900 shadow-md",
        )}
      >
        {children}
      </div>
    </>
  );
}

/** Call from a menu item click to close its menu. */
export function closeMenu(event: SyntheticEvent) {
  (event.currentTarget as HTMLElement).closest<HTMLElement>("[popover]")?.hidePopover();
}

export const menuItemClass =
  "flex h-11 w-full items-center gap-2 rounded-sm px-3 text-left text-body text-gray-700 hover:bg-primary-50 focus-visible:bg-primary-50 md:h-9";
