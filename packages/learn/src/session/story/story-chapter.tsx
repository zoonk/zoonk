import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, FlagIcon } from "lucide-react";

/** As many lessons as a phone's row holds as checks; a longer chapter draws its last ones. */
const MOST_CHECKS = 6;

const FLAG_HALO = "shadow-[0_0_0_8px_color-mix(in_oklab,var(--success)_22%,transparent)]";

/**
 * A finished chapter as a story screen's object: its lessons as a line of checks that ends in a
 * flag. Without a count the line alone leads to the flag, so no lesson is drawn that wasn't counted.
 */
export function StageChapter({
  arrives = false,
  lessons,
}: {
  arrives?: boolean;
  lessons: number | null;
}) {
  const checks = Math.min(lessons ?? 0, MOST_CHECKS);

  return (
    <div
      aria-hidden="true"
      className="flex w-full max-w-80 items-center self-center"
      data-slot="stage-chapter"
    >
      {Array.from({ length: checks }, (_, index) => (
        <span className="contents" key={index}>
          <span className="bg-success text-background flex size-7 shrink-0 items-center justify-center rounded-full [@media(width<20em)]:size-5">
            <CheckIcon className="size-3.5" />
          </span>
          <span className="bg-success h-0.5 min-w-2 flex-1" />
        </span>
      ))}
      {checks === 0 && <span className="bg-success h-0.5 flex-1" />}
      <span
        className={cn(
          "bg-success text-background flex size-14 shrink-0 items-center justify-center rounded-full",
          FLAG_HALO,
          arrives && "animate-settle",
        )}
        data-slot="stage-chapter-flag"
      >
        <FlagIcon className="size-6" />
      </span>
      {checks === 0 && <span className="h-0.5 flex-1" />}
    </div>
  );
}
