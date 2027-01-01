import { cn } from "@zoonk/ui/lib/utils";

/** What a line of text or a control nobody reads stands for; `width` is its share of the room. */
export function TextLine({ className, width }: { className?: string; width: number }) {
  return (
    <span
      className={cn("bg-foreground/15 block h-2 rounded-full", className)}
      style={{ width: `${width}%` }}
    />
  );
}

export function PlaceDot({ next = false }: { next?: boolean }) {
  return (
    <span
      className={cn(
        "block size-2 shrink-0 rounded-full",
        next ? "bg-success ring-success/40 ring-3" : "bg-foreground/20",
      )}
    />
  );
}

export const LOOSE_CARD = "bg-card text-card-foreground shadow-lg";
