"use client";

/**
 * A chip on the composer that opens a panel above itself.
 *
 * Shared by the model and effort pickers so the two behave identically: same
 * dismissal rules, same placement, same trigger metrics. Two controls that sit
 * side by side and close differently is the kind of small inconsistency people
 * feel without being able to name.
 *
 * Opens upward, because the composer sits on the bottom edge.
 *
 * How it is anchored depends on the room available. On a wide screen it hangs
 * off the right edge of its chip, where it grows into the conversation. On a
 * phone it cannot: the chips sit mid-viewport and the panel is wider than the
 * space either side of them, so anchoring to the chip puts half of it off the
 * screen. There it becomes a sheet spanning the viewport instead.
 */

import { useEffect, useId, useRef, useState } from "react";
import { classNames } from "@/lib/format";
import { ChevronIcon } from "@/components/ui/icons";

export function PickerPopover({
  label,
  summary,
  leading,
  disabled = false,
  width = "18rem",
  children,
}: {
  /** Names the control for assistive tech; not painted. */
  label: string;
  /** What is currently chosen, shown on the chip. */
  summary: React.ReactNode;
  /** A dot or glyph before the summary. */
  leading?: React.ReactNode;
  disabled?: boolean;
  width?: string;
  /** Rendered inside the panel. Receives a way to close it. */
  children: (close: () => void) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  // Close on outside click and on Escape — a menu that traps you is worse than
  // no menu at all.
  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        disabled={disabled}
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        className={classNames(
          "flex h-8 max-w-full items-center gap-1.5 rounded-full border px-2.5",
          "text-[12.5px] font-medium transition-colors",
          "disabled:cursor-not-allowed disabled:opacity-50",
          open
            ? "border-line-strong bg-raised text-ink"
            : "border-line bg-panel text-ink-soft hover:border-line-strong hover:bg-hover hover:text-ink",
        )}
      >
        {leading}
        <span className="min-w-0 truncate">{summary}</span>
        <ChevronIcon
          className={classNames(
            "h-3 w-3 shrink-0 text-ink-faint transition-transform",
            open ? "-rotate-90" : "rotate-90",
          )}
        />
      </button>

      {open ? (
        <div
          id={panelId}
          className={classNames(
            "animate-in z-50 overflow-y-auto overscroll-contain rounded-xl border border-line bg-panel shadow-pop",
            // Phone: a sheet pinned to both edges, sitting clear of the
            // composer. The offset is measured against the composer at its
            // resting height — two rows of controls plus the box.
            "fixed inset-x-3 bottom-36 max-h-[min(55vh,24rem)]",
            // Wider: back to a popover hanging off the chip.
            "sm:absolute sm:inset-x-auto sm:bottom-full sm:right-0 sm:mb-2 sm:w-[var(--picker-width)] sm:max-h-[min(70vh,28rem)] sm:max-w-[calc(100vw-1.5rem)]",
          )}
          style={{ "--picker-width": width } as React.CSSProperties}
        >
          {children(() => setOpen(false))}
        </div>
      ) : null}
    </div>
  );
}

/** The heading above a group of options inside a panel. */
export function PickerHeading({ children }: { children: React.ReactNode }) {
  return (
    <p className="px-3 pb-1.5 pt-2.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-faint">
      {children}
    </p>
  );
}

/** The trailing note under a panel's options. */
export function PickerNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="border-t border-line px-3 py-2 text-[10.5px] leading-snug text-ink-faint">
      {children}
    </p>
  );
}

/**
 * One selectable row.
 *
 * The selected row is marked twice — a wash and a dot — because the wash alone
 * is nearly invisible next to a hovered row.
 */
export function PickerOption({
  selected,
  onSelect,
  children,
}: {
  selected: boolean;
  onSelect: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-selected={selected}
      role="option"
      className={classNames(
        "flex w-full items-start gap-2.5 px-3 py-2 text-left transition-colors",
        selected ? "bg-raised" : "hover:bg-hover",
      )}
    >
      <span className="min-w-0 flex-1">{children}</span>
      <span
        className={classNames(
          "mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full",
          selected ? "bg-accent" : "bg-transparent",
        )}
      />
    </button>
  );
}
