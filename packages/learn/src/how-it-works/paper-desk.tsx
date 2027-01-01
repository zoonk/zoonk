import { cn } from "@zoonk/ui/lib/utils";

/**
 * A moment of studying, drawn twice: the usual way in ink on school paper, and Zoonk's as a card laid
 * over it. The paper stays in sight under the card, so a still picture compares them too. The words
 * beside it say the same, so it has no name of its own.
 */
export function PaperDesk({
  card,
  children,
  className,
  size = "md",
}: {
  /** Left out while only the usual way shows. */
  card?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  /** How much of the paper the card covers where it's too narrow for both side by side. */
  size?: "lg" | "md";
}) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "school-paper @container/desk relative h-[21em] w-full overflow-hidden rounded-[0.875em] text-start",
        className,
      )}
      data-slot="paper-desk"
      data-turned={card ? true : undefined}
    >
      <div
        className={cn(
          "absolute inset-0 ps-[2.1em] pe-[1.1em] pt-[1.75em] transition-opacity @min-[36em]/desk:inset-e-[55%]",
          card && "opacity-50",
        )}
      >
        {children}
      </div>

      {card && (
        <div
          className={cn(
            "bg-card text-card-foreground animate-settle absolute inset-x-[1em] bottom-[1em] flex flex-col justify-center overflow-hidden rounded-[0.875em] shadow-[0_0.5em_1.75em_#00000029] [--settle-from:0.94] @min-[36em]/desk:inset-y-[1.5em] @min-[36em]/desk:inset-s-[45%] @min-[36em]/desk:inset-e-[1.5em]",
            size === "lg" ? "top-[3.75em]" : "top-[5.5em]",
          )}
          data-slot="paper-desk-card"
        >
          {card}
        </div>
      )}
    </div>
  );
}

/** A line of handwriting nobody has to read. */
export function Scribble({ className, width }: { className?: string; width: number }) {
  return (
    <span
      className={cn("block h-[0.45em] rounded-full bg-current opacity-60", className)}
      style={{ width: `${width}%` }}
    />
  );
}

/** A line of text on one of our cards, where what it says doesn't matter. */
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
