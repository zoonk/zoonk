import { MeterFill, MeterPart, MeterParts } from "@zoonk/ui/components/meter";
import { CEFR_LEVELS, type CefrLevel } from "@zoonk/utils/cefr";
import { DaySegment } from "../today/day-segments";
import { getBandFill, getRangeStates } from "./_utils/level-scale";

type LevelBarValue =
  | { range?: never; score: number }
  | { range: { high: CefrLevel; low: CefrLevel } | undefined; score?: never };

export function LevelBar({ range, score }: LevelBarValue) {
  return (
    <MeterParts as="span" data-slot="level-bar">
      {score === undefined
        ? getRangeStates(range).map(({ id, state }) => <DaySegment key={id} state={state} />)
        : CEFR_LEVELS.map((level, band) => (
            <MeterPart as="span" key={level}>
              <MeterFill as="span" className="bg-success" share={getBandFill({ band, score })} />
            </MeterPart>
          ))}
    </MeterParts>
  );
}
