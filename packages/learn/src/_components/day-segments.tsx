import { METER_PARTS_CLASS, MeterPart } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";

const PERCENT = 100;

export type DaySegmentState = "ahead" | "current" | "done";

const SEGMENT_STATE_CLASS: Record<DaySegmentState, string> = {
  ahead: "",
  current: "bg-transparent ring-success ring-[1.5px] ring-inset",
  done: "bg-success",
};

/** The track of a step ahead, dark enough to count the steps left. */
export const AHEAD_STEP_CLASS = "bg-foreground/20 contrast-more:bg-foreground/50";

/**
 * `share` is 0 to 1, and `arrives` fills it in once. Server components draw it too (the public
 * pages' example).
 */
export function DaySegment({
  arrives = false,
  className,
  share = 0,
  state,
}: {
  arrives?: boolean;
  className?: string;
  share?: number;
  state: DaySegmentState;
}) {
  return (
    <MeterPart
      as="span"
      className={cn("relative overflow-hidden", SEGMENT_STATE_CLASS[state], className)}
    >
      {share > 0 && (
        <span
          className={cn(
            "bg-success absolute inset-y-0 inset-s-0",
            arrives && "animate-fill origin-left rtl:origin-right",
          )}
          style={{ width: `${share * PERCENT}%` }}
        />
      )}
    </MeterPart>
  );
}

export type DayMeterPart = { id: number | string; state: DaySegmentState };

/**
 * Study steps as equal parts; a single step draws no meter. Without a `label` it hides from
 * assistive tech, for a screen whose words already say it.
 */
export function DayMeter({ label, parts }: { label?: string; parts: readonly DayMeterPart[] }) {
  if (parts.length < 2) {
    return null;
  }

  return (
    <div
      aria-hidden={label ? undefined : true}
      aria-label={label}
      className={METER_PARTS_CLASS}
      data-slot="day-meter"
      role={label ? "img" : undefined}
    >
      {parts.map((part) => (
        <DaySegment
          className={part.state === "ahead" ? AHEAD_STEP_CLASS : undefined}
          key={part.id}
          state={part.state}
        />
      ))}
    </div>
  );
}
