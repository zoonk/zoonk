import { cn } from "@zoonk/ui/lib/utils";

/** In the dark a card is the lighter surface, so what lies on the stage steps up from it. */
const LIFTED =
  "dark:[--card:var(--surface-3)] dark:[--muted:color-mix(in_srgb,var(--foreground)_10%,var(--surface-3))]";

const BEHIND =
  "translate-y-[calc(50%-9.9em)] scale-[0.94] @min-[34em]/stage:translate-x-[calc(50%-50cqw+1.5em)] @min-[34em]/stage:translate-y-0 @min-[34em]/stage:scale-90";

const IN_FRONT =
  "top-[6.4em] inset-x-[1em] bottom-[1em] @min-[34em]/stage:inset-y-[1.5em] @min-[34em]/stage:inset-s-[47%] @min-[34em]/stage:inset-e-[1.5em]";

/** It waits for what turns into it to be in place, or a name would show twice on the way. */
const TURNED_INTO =
  "w-[calc(100%-2em)] max-w-[23em] justify-self-center [animation-delay:var(--transition-duration-base)]";

/**
 * A moment of studying, drawn twice: what a learner knows from elsewhere in the middle, and ours as the
 * card their press brings in. The words beside it say the same, so it has no name of its own.
 */
export function Stage({
  becomes = false,
  card,
  children,
}: {
  /** What was there turns into the card. Otherwise it stays in sight behind it, to compare. */
  becomes?: boolean;
  card?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div
      aria-hidden="true"
      className="bg-muted dark:bg-card @container/stage relative grid h-[22em] w-full place-items-center overflow-hidden rounded-[1.25em] text-start"
      data-slot="stage"
    >
      <div
        className={cn(
          "duration-settle transition-[translate,scale,opacity] ease-out",
          LIFTED,
          card && (becomes ? "opacity-0 motion-safe:delay-(--transition-duration-base)" : BEHIND),
        )}
      >
        {children}
      </div>

      {card && (
        <div
          className={cn(
            "bg-card text-card-foreground animate-settle absolute flex flex-col justify-center overflow-hidden rounded-[1.1em] shadow-[0_0.5em_2em_#00000024] [--settle-from:0.94] dark:shadow-[0_0.5em_2em_#00000066]",
            LIFTED,
            becomes ? TURNED_INTO : IN_FRONT,
          )}
          data-slot="stage-card"
        >
          {card}
        </div>
      )}
    </div>
  );
}
