"use client";

import { useExtracted, useFormatter } from "next-intl";
import { Readout } from "../../_components/finish-readout";
import { StageObject, StageReadouts, StageTitle } from "../../_components/stage";
import { StageBrainPower } from "../../_components/stage-readouts";
import { useStopTitle } from "../../_components/stop-copy";
import { type LineStop, StopsLine } from "../../_components/stops-line";
import { useSetProgressText } from "../../_components/use-set-progress-text";
import { FinishedChapterMoment } from "../../mind-maps/finished-chapter-map";
import { getStopKind } from "../set-stops";
import { type StoryBeat } from "./story-beats";

type BlockBeat = Extract<StoryBeat, { kind: "block" }>;

function getLine({ nextKind, stops }: BlockBeat): LineStop[] {
  const done = stops.map((stop): LineStop => ({ kind: getStopKind(stop), state: stop.status }));

  return nextKind ? [...done, { kind: getStopKind({ kind: nextKind }), state: "onto" }] : done;
}

/** The block's name, else its one stop's: a long task is named by what the learner did. */
function useBlockTitle() {
  const t = useExtracted();
  const stopTitle = useStopTitle();

  return ({ stops, title }: BlockBeat): string => {
    const [only, ...others] = stops;

    if (title) {
      return title;
    }

    return only && others.length === 0
      ? stopTitle({ kind: only.kind, number: null, title: null })
      : t({
          description:
            "[completion-status] Indicates that a learning item, task, or preparation step is finished.",
          id: "studyItemDone",
          message: "Done",
        });
  };
}

export function LessonsDone({ count }: { count: number }) {
  const t = useExtracted();
  const format = useFormatter();

  return (
    <Readout
      label={t({
        description: "Under a number: how many lessons the learner just finished, such as “3”.",
        message: "{count, plural, one {lesson done} other {lessons done}}",
        values: { count },
      })}
      size="stage"
    >
      {format.number(count)}
    </Readout>
  );
}

/**
 * A finished block: its stops as a line of checks running on to the next block's first stop, its
 * name, what it earned, and the chapter's map when it finished one. A readout with nothing earned
 * isn't drawn.
 */
export function SetDoneScreen({
  arrives,
  beat,
  goalId,
}: {
  arrives: boolean;
  beat: BlockBeat;
  goalId: string | null;
}) {
  const title = useBlockTitle();
  const progressText = useSetProgressText();

  return (
    <>
      <StageObject>
        <StopsLine
          arrives={arrives}
          className="mb-8 [@media(height<36em)]:mb-2"
          label={progressText(beat.stops)}
          stops={getLine(beat)}
          through={beat.nextKind !== null}
        />
      </StageObject>
      <StageTitle>{title(beat)}</StageTitle>
      <div className="row-start-5 flex w-full flex-col gap-4 self-start">
        <StageReadouts>
          {beat.lessonsDone > 0 && <LessonsDone count={beat.lessonsDone} />}
          {beat.brainPower > 0 && <StageBrainPower arrives={arrives} points={beat.brainPower} />}
        </StageReadouts>
        {beat.chapterId && goalId && (
          <div className="text-left">
            <FinishedChapterMoment
              chapter={{ chapterId: beat.chapterId, goalId, title: title(beat) }}
            />
          </div>
        )}
      </div>
    </>
  );
}
