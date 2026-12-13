import { METER_PARTS_CLASS, MeterPart } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";

const PERCENT = 100;

export type DaySegmentState = "ahead" | "current" | "done";

const SEGMENT_STATE_CLASS: Record<DaySegmentState, string> = {
  ahead: "",
  current: "bg-transparent ring-success ring-[1.5px] ring-inset",
  done: "bg-success",
};

/** `share` is 0 to 1. Server components draw it too (the public pages' example and plan phases). */
export function DaySegment({
  className,
  share = 0,
  state,
  weight = 1,
}: {
  className?: string;
  share?: number;
  state: DaySegmentState;
  weight?: number;
}) {
  return (
    <MeterPart
      as="span"
      className={cn("relative overflow-hidden", SEGMENT_STATE_CLASS[state], className)}
      weight={Math.max(1, weight)}
    >
      {share > 0 && (
        <span
          className="bg-success absolute inset-y-0 left-0"
          style={{ width: `${share * PERCENT}%` }}
        />
      )}
    </MeterPart>
  );
}

export type DayMeterPart = { id: number | string; share?: number; state: DaySegmentState };

/**
 * Study steps as equal parts; a single step draws no meter. Without a `label` it hides from
 * assistive tech, for a screen whose words already say it.
 */
export function DayMeter({
  className,
  label,
  parts,
}: {
  className?: string;
  label?: string;
  parts: readonly DayMeterPart[];
}) {
  if (parts.length < 2) {
    return null;
  }

  return (
    <div
      aria-hidden={label ? undefined : true}
      aria-label={label}
      className={cn(METER_PARTS_CLASS, className)}
      data-slot="day-meter"
      role={label ? "img" : undefined}
    >
      {parts.map((part) => (
        <DaySegment
          className={
            part.state === "ahead" ? "bg-foreground/20 contrast-more:bg-foreground/50" : undefined
          }
          key={part.id}
          share={part.share}
          state={part.state}
        />
      ))}
    </div>
  );
}
