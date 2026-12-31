import { MeterFill, MeterPart, MeterParts } from "@zoonk/ui/components/meter";
import { CEFR_LEVELS, type CefrLevel } from "@zoonk/utils/cefr";
import { DaySegment } from "../_components/day-segments";
import { getBandFill, getRangeStates } from "./_utils/level-scale";

type LevelBarValue =
  | { range?: never; score: number }
  | { range: { high: CefrLevel; low: CefrLevel } | undefined; score?: never };

export function LevelBar({ range, score, start }: LevelBarValue & { start?: string }) {
  return (
    <MeterParts as="span" className={start ? "my-2" : undefined} data-slot="level-bar">
      {score === undefined
        ? getRangeStates(range).map(({ id, state }) => (
            <span className="relative flex min-w-1 flex-1" key={id}>
              <DaySegment state={state} />
              {id === start && (
                <span className="bg-foreground text-background absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full px-1.5 font-mono text-xs leading-5 font-medium">
                  {start}
                </span>
              )}
            </span>
          ))
        : CEFR_LEVELS.map((level, band) => (
            <MeterPart as="span" key={level}>
              <MeterFill as="span" className="bg-success" share={getBandFill({ band, score })} />
            </MeterPart>
          ))}
    </MeterParts>
  );
}
