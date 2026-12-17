"use client";

import { useExtracted } from "next-intl";
import { StageObject, StageReadouts, StageTitle } from "../../_components/stage";
import { StageBrainPower } from "../../_components/stage-readouts";
import { type StoryBeat } from "./story-beats";
import { StageChapter } from "./story-chapter";
import { LessonsDone } from "./story-set-done";

/** A stage of the plan completed without a fight, whose win has its own screen. */
export function StageWonScreen({
  arrives,
  beat,
}: {
  arrives: boolean;
  beat: Extract<StoryBeat, { kind: "stageWon" }>;
}) {
  const t = useExtracted();

  return (
    <>
      <StageObject>
        <StageChapter arrives={arrives} lessons={beat.lessonsDone || null} />
      </StageObject>
      <StageTitle>
        {t({
          description:
            "The learner finished one of the numbered parts of their plan, each about ten lessons long.",
          message: "Stage {number, number} complete",
          values: { number: beat.number },
        })}
      </StageTitle>
      <StageReadouts>
        {beat.lessonsDone > 0 && <LessonsDone count={beat.lessonsDone} />}
        {beat.brainPower > 0 && <StageBrainPower arrives={arrives} points={beat.brainPower} />}
      </StageReadouts>
    </>
  );
}
