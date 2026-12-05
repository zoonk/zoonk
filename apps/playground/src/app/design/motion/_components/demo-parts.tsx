import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { cn } from "@zoonk/ui/lib/utils";

const DEMO_LEVEL = 4;

const MISSION_FILLS = [1, 1, 0] as const;
const JUST_DONE = 1;
const JUST_DONE_FROM = 0.5;

export function plus(value: number): string {
  return `+${value}`;
}

function beat(delayMs: number): React.CSSProperties {
  return { animationDelay: `${delayMs}ms` };
}

export function LevelBadge({ delayMs = 0 }: { delayMs?: number }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "animate-settle flex size-10 shrink-0 items-center justify-center rounded-full text-base font-semibold tabular-nums ring-1 ring-black/10 ring-inset",
        "bg-belt-orange",
        "text-black/80",
      )}
      style={beat(delayMs)}
    >
      {DEMO_LEVEL}
    </span>
  );
}

export function MissionsTrack({ delayMs = 0 }: { delayMs?: number }) {
  const fillFrom: CSSPropertiesWithVariables = { ...beat(delayMs), "--fill-from": JUST_DONE_FROM };

  return (
    <span aria-hidden="true" className="flex h-1.5 gap-0.5">
      {MISSION_FILLS.map((fill, index) => (
        <span
          className="bg-brain/15 dark:bg-brain/30 rounded-meter relative flex-1 overflow-hidden"
          // oxlint-disable-next-line react/no-array-index-key -- Segments are the day's missions.
          key={index}
        >
          <span
            className={cn(
              "bg-brain absolute inset-y-0 left-0 w-full",
              fill === 0 && "hidden",
              index === JUST_DONE && "animate-fill origin-left",
            )}
            style={index === JUST_DONE ? fillFrom : undefined}
          />
        </span>
      ))}
    </span>
  );
}
