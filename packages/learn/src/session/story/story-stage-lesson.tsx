"use client";

import { useExtracted } from "next-intl";
import { StageObject, StageReadouts, StageTitle } from "../../_components/stage";
import { StageBrainPower } from "../../_components/stage-readouts";
import { type LineStop, StopsLine } from "../../_components/stops-line";
import { usePathStageText } from "../../_components/use-path-stage-text";
import { usePathStageName } from "../../journey/path-stage-row";

export function StageLessonScreen({
  arrives,
  brainPower,
  goalLessonsDone,
  stage,
}: {
  arrives: boolean;
  brainPower: number;
  goalLessonsDone: number;
  stage: { lessonsDone: number; lessonsTotal: number; number: number };
}) {
  const t = useExtracted();
  const name = usePathStageName();
  const text = usePathStageText();

  const stops = Array.from({ length: stage.lessonsTotal }, (_, index): LineStop => ({
    kind: "lesson",
    state: index < stage.lessonsDone ? "done" : "later",
  }));

  return (
    <>
      <StageObject className="flex-col items-center justify-end gap-6 [@media(height<36em)]:gap-3">
        <p aria-hidden="true" className="text-muted-foreground text-sm lg:text-base">
          {name(stage.number)}
        </p>
        <StopsLine
          arrives={arrives}
          className="mb-3 [@media(height<36em)]:mb-0"
          label={text(stage)}
          stops={stops}
        />
      </StageObject>
      <StageTitle>
        {t("{count, plural, one {# lesson done} other {# lessons done}}", {
          count: goalLessonsDone,
        })}
      </StageTitle>
      <StageReadouts className="[--readout-size:1.5rem] lg:[--readout-size:2rem]">
        {brainPower > 0 && <StageBrainPower arrives={arrives} points={brainPower} />}
      </StageReadouts>
    </>
  );
}
