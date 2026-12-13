import { cn } from "@zoonk/ui/lib/utils";
import { CEFR_LEVELS } from "@zoonk/utils/cefr";
import { getBandFill } from "./_utils/level-scale";

const PERCENT = 100;

type LevelBarValue =
  | { range?: never; score: number }
  /** The bands a skill's level lies within, lowest to highest, as indexes of `CEFR_LEVELS`. */
  | { range: { high: number; low: number; start?: string }; score?: never };

function getFill({ band, range, score }: LevelBarValue & { band: number }): number {
  if (range) {
    return band >= range.low && band <= range.high ? 1 : 0;
  }

  return getBandFill({ band, score });
}

export function LevelBar({ className, ...value }: LevelBarValue & { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex items-center gap-0.75",
        value.range?.start ? "min-h-5" : "h-1",
        className,
      )}
      data-slot="level-bar"
    >
      {CEFR_LEVELS.map((band, index) => (
        <span className="bg-surface-3 relative h-1 flex-1 rounded-xs" key={band}>
          <span
            className="bg-success block h-full rounded-xs"
            style={{ width: `${getFill({ ...value, band: index }) * PERCENT}%` }}
          />
          {value.range?.start === band && (
            <span className="bg-foreground text-background absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full px-1.5 font-mono text-xs leading-5 font-medium">
              {band}
            </span>
          )}
        </span>
      ))}
    </span>
  );
}
