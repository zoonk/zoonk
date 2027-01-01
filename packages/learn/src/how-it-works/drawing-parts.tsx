import { cn } from "@zoonk/ui/lib/utils";

/** A line of text where what it says doesn't matter. */
export function TextLine({ className, width }: { className?: string; width: number }) {
  return (
    <span
      className={cn("bg-foreground/15 block h-[0.5em] rounded-full", className)}
      style={{ width: `${width}%` }}
    />
  );
}

/** The learner's place in a list: the next one's blue dot with its halo, or one still ahead. */
export function PlaceDot({ next = false }: { next?: boolean }) {
  return (
    <span
      className={cn(
        "block size-[0.55em] shrink-0 justify-self-center rounded-full",
        next
          ? "bg-success shadow-[0_0_0_0.22em_color-mix(in_oklab,var(--success)_25%,transparent)]"
          : "bg-foreground/20",
      )}
    />
  );
}

/** What everything loose on a stage or a poster is made of: a white card with a soft shadow. */
export const LOOSE_CARD = "bg-card text-card-foreground shadow-[0_0.3em_1em_#0000001a]";
