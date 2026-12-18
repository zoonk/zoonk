"use client";

import { SpokenMath } from "@zoonk/learn/rich-text/spoken-math";
import { LineMarker } from "@zoonk/ui/components/line-marker";
import { cn } from "@zoonk/ui/lib/utils";
import { Check, X } from "lucide-react";

export function ActivitySelectGrid({
  className,
  columns = 2,
  label,
  ...props
}: React.ComponentProps<"div"> & { columns?: 1 | 2 | 3; label: string }) {
  return (
    <div
      aria-label={label}
      className={cn(
        "grid gap-2",
        columns === 1 && "grid-cols-1",
        columns === 2 && "grid-cols-2",
        columns === 3 && "grid-cols-3",
        className,
      )}
      data-slot="activity-select-grid"
      role="group"
      {...props}
    />
  );
}

type SelectState = "correct" | "incorrect" | null;

export function ActivitySelectGridItem({
  children,
  className,
  disabled,
  isSelected,
  onToggle,
  reserveMarker = false,
  resultState = null,
}: {
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
  isSelected: boolean;
  onToggle: () => void;
  reserveMarker?: boolean;
  resultState?: SelectState;
}) {
  return (
    <button
      aria-pressed={isSelected}
      className={cn(
        "focus-visible:ring-ring/50 data-[held=checked]:bg-selected-tint data-[held=checked]:border-selected data-[held=unchecked]:border-border! flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-center text-sm tabular-nums transition-colors outline-none select-none focus-visible:ring-[3px] data-[held=unchecked]:bg-transparent!",
        !resultState && !isSelected && "border-border focus-visible:border-ring hover:bg-accent",
        // A tile has no mark of its own, so its pick also takes the text color's line.
        !resultState && isSelected && "bg-selected-tint border-selected",
        resultState === "correct" &&
          "border-success/60 bg-success/10 text-success-text font-medium",
        resultState === "incorrect" &&
          "border-destructive/60 bg-destructive/10 text-destructive-text in-data-arrives:animate-dip",
        disabled && "pointer-events-none",
        className,
      )}
      data-slot="activity-select-grid-item"
      disabled={disabled}
      onClick={onToggle}
      type="button"
    >
      <span className="flex items-center gap-1.5">
        {reserveMarker && !resultState && <span aria-hidden="true" className="size-4 flex-none" />}
        {resultState && (
          <LineMarker>
            {resultState === "correct" ? (
              <Check
                aria-hidden="true"
                className="in-data-arrives:animate-draw size-4 [--draw-from:-24]"
              />
            ) : (
              <X aria-hidden="true" className="in-data-arrives:animate-draw size-4" />
            )}
          </LineMarker>
        )}
        <span className="min-w-0 text-balance">
          <SpokenMath>{children}</SpokenMath>
        </span>
      </span>
    </button>
  );
}
