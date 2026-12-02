import { METER_PARTS_CLASS, MeterPart } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";

const PERCENT = 100;

export type DaySegmentState = "ahead" | "current" | "done";

/** A part the learner can't start, such as a lesson past the free ones: hatched on the track. */
const CAPPED_CLASS =
  "[background:repeating-linear-gradient(-45deg,color-mix(in_oklab,var(--color-foreground)_22%,transparent)_0_1.5px,transparent_1.5px_4px)]";

const SEGMENT_STATE_CLASS: Record<DaySegmentState, string> = {
  ahead: "",
  current: "bg-transparent ring-success ring-[1.5px] ring-inset",
  done: "bg-success",
};

/**
 * `share` is 0 to 1; `filling` draws a done part filling up from empty. Server components draw it
 * too (the public pages' example day and plan phases).
 */
export function DaySegment({
  capped = false,
  className,
  filling = false,
  share = 0,
  state,
  weight = 1,
}: {
  capped?: boolean;
  className?: string;
  filling?: boolean;
  share?: number;
  state: DaySegmentState;
  weight?: number;
}) {
  return (
    <MeterPart
      as="span"
      className={cn(
        "relative overflow-hidden",
        !filling && SEGMENT_STATE_CLASS[state],
        capped && CAPPED_CLASS,
        className,
      )}
      data-capped={capped || undefined}
      data-filling={filling || undefined}
      weight={Math.max(1, weight)}
    >
      {filling && <span className="bg-success animate-fill absolute inset-0 origin-left" />}
      {share > 0 && (
        <span
          className="bg-success absolute inset-y-0 left-0"
          style={{ width: `${share * PERCENT}%` }}
        />
      )}
    </MeterPart>
  );
}

export type DayMeterPart = {
  capped?: boolean;
  id: number | string;
  share?: number;
  state: DaySegmentState;
};

/** A day of one part draws no meter. */
export function drawsDayMeter({
  held,
  parts,
}: {
  held: boolean;
  parts: readonly unknown[];
}): boolean {
  return parts.length + Number(held) >= 2;
}

/**
 * The day's blocks as equal parts, so the meter, the count and the percent say one thing. `held`
 * adds one part for time the day keeps for lessons not on the list yet, so the meter never looks
 * full while more is coming. Without a `label` it hides from assistive tech, for a screen whose
 * words already say it.
 */
export function DayMeter({
  className,
  fillingId,
  held = false,
  label,
  parts,
}: {
  className?: string;
  fillingId?: number | string | null;
  held?: boolean;
  label?: string;
  parts: readonly DayMeterPart[];
}) {
  if (!drawsDayMeter({ held, parts })) {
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
          capped={part.capped}
          filling={part.id === fillingId}
          key={part.id}
          share={part.share}
          state={part.state}
        />
      ))}
      {held && <DaySegment state="ahead" />}
    </div>
  );
}
