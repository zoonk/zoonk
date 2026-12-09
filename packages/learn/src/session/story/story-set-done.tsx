"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted, useFormatter } from "next-intl";
import { Readout } from "../../_components/finish-readout";
import { useSetProgressText } from "../../_components/set-meter";
import { StageObject, StageReadouts, StageTitle } from "../../_components/stage";
import { StageBrainPower } from "../../_components/stage-readouts";
import { useStopTitle } from "../../_components/stop-copy";
import { type LineStop, StopsLine } from "../../_components/stops-line";
import { getStopKind } from "../set-stops";
import { type StoryBeat } from "./story-beats";

type SetDoneBeat = Extract<StoryBeat, { kind: "setDone" }>;

function getLine({ nextKind, stops }: SetDoneBeat): LineStop[] {
  const done = stops.map((stop): LineStop => ({ kind: getStopKind(stop), state: stop.status }));

  return nextKind ? [...done, { kind: getStopKind({ kind: nextKind }), state: "later" }] : done;
}

/** The set's name, else its one stop's: a long task is named by what the learner did. */
function useSetTitle() {
  const t = useExtracted();
  const stopTitle = useStopTitle();

  return ({ stops, title }: SetDoneBeat): string => {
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

function LessonsDone({ count }: { count: number }) {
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
 * A finished set: its stops as a line of checks running on to the next set's first stop, its name,
 * and what it earned. A readout with nothing earned isn't drawn.
 */
export function SetDoneScreen({ arrives, beat }: { arrives: boolean; beat: SetDoneBeat }) {
  const title = useSetTitle();
  const progressText = useSetProgressText();

  return (
    <>
      <StageObject>
        <StopsLine
          arrives={arrives}
          className={cn(
            "mb-8 [@media(height<36em)]:mb-2",
            beat.nextKind && "-me-6 w-[calc(100%+1.5rem)]",
          )}
          label={progressText(beat.stops)}
          onward={beat.nextKind !== null}
          stops={getLine(beat)}
        />
      </StageObject>
      <StageTitle>{title(beat)}</StageTitle>
      <StageReadouts>
        {beat.lessonsDone > 0 && <LessonsDone count={beat.lessonsDone} />}
        {beat.brainPower > 0 && <StageBrainPower arrives={arrives} points={beat.brainPower} />}
      </StageReadouts>
    </>
  );
}
