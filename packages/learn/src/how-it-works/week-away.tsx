import { cn } from "@zoonk/ui/lib/utils";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { LOOSE_CARD } from "./drawing-parts";

/** To the learner's place on the road (`RoadCard`), where the same buddy then stands awake. */
const TO_ITS_PLACE =
  "translate-x-[-3.5em] translate-y-[-3.1em] scale-[0.7] @min-[34em]/stage:translate-x-[-4.2em]";

/** A week with no study in it, and the buddy asleep on it. Nothing in it says what a learner owes. */
export function WeekAway({ buddy, over }: { buddy: React.ReactNode; over: boolean }) {
  return (
    <div className="flex w-[18em] flex-col items-center">
      <span
        className={cn(
          "duration-settle relative z-1 mb-[-0.7em] w-[11.5em] origin-bottom transition-[translate,scale] ease-out",
          over && TO_ITS_PLACE,
        )}
      >
        {buddy}
      </span>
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
