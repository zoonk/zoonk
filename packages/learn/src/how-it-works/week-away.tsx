import { cn } from "@zoonk/ui/lib/utils";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { LOOSE_CARD } from "./drawing-parts";

/** The learner's place on the road (`RoadCard`, as wide as the stage lets it), where the same buddy then stands awake. */
const ON_THE_ROAD = { scale: 0.7, translate: "calc(0.94em - min(100cqw - 5em, 20em) / 4) -2.95em" };

/** A week with no study in it, and the buddy asleep on it. Nothing in it says what a learner owes. */
export function WeekAway({ buddy, over }: { buddy: React.ReactNode; over: boolean }) {
  return (
    <div className="flex flex-col items-center" style={{ width: "18em" }}>
      <span
        className="duration-settle relative z-10 origin-bottom transition-[translate,scale] ease-out"
        style={{ marginBottom: "-0.7em", width: "11.5em", ...(over && ON_THE_ROAD) }}
      >
        {buddy}
      </span>
      <div className={cn(LOOSE_CARD, "flex w-full justify-between rounded-2xl p-6")}>
        {Array.from({ length: DAYS_PER_WEEK }, (_, day) => (
          <span className="ring-border size-7 rounded-full ring-2 ring-inset" key={day} />
        ))}
      </div>
    </div>
  );
}
