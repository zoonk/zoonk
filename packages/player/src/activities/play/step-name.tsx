import { cn } from "@zoonk/ui/lib/utils";

/** A letter's width in this face, for a long name to fit its line. */
const LETTER_WIDTH = 0.68;

/** The one thing to read from across the table, as large as its stage allows. */
export function StepName({ className, name }: { className?: string; name: string }) {
  return (
    <p
      aria-hidden="true"
      className={cn("shrink-0 text-center leading-none font-semibold whitespace-nowrap", className)}
      data-slot="play-step-name"
      style={{
        fontSize: `min(var(--step-name, 20cqb), 11rem, calc(var(--step-name-room, 100cqi) / ${Math.max(2, name.length) * LETTER_WIDTH}))`,
      }}
    >
      {name}
    </p>
  );
}
