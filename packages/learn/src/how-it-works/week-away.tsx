import { cn } from "@zoonk/ui/lib/utils";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { LOOSE_CARD } from "./drawing-parts";

/** A week with no study in it, and the buddy asleep on it. Nothing in it says what a learner owes. */
export function WeekAway({
  buddy,
}: {
  /** The learner's buddy, asleep, filling the width it's given. */
  buddy: React.ReactNode;
}) {
  return (
    <div className="flex w-[18em] flex-col items-center">
      <span className="relative z-1 mb-[-0.7em] w-[11.5em]">{buddy}</span>
      <div
        className={cn(
          LOOSE_CARD,
          "flex w-full justify-between rounded-[1.1em] px-[1.3em] py-[1.3em]",
        )}
      >
        {Array.from({ length: DAYS_PER_WEEK }, (_, day) => (
          <span
            className="size-[1.75em] rounded-full shadow-[inset_0_0_0_0.16em_var(--border)]"
            key={day}
          />
        ))}
      </div>
    </div>
  );
}
