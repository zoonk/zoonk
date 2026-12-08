"use client";

import { type WarmUpDeck } from "@zoonk/core/library/warm-ups/warm-up-contract";
import { CelebrationScope } from "@zoonk/ui/hooks/use-celebration";
import { useExtracted } from "next-intl";
import { type LessonNotWritten } from "../_components/lesson-not-written-notice";
import { Stage, StageObject } from "../_components/stage";
import { StopsLine } from "../_components/stops-line";
import { type LessonKind } from "../generation/generation-kinds";
import { WaitScreen } from "../wait/wait-screen";
import { getDayStops } from "./day-stops";
import { NextStopActionBar, useNextStopStart } from "./next-stop-bar";
import { NotWritten, Waiting } from "./next-stop-wait";
import { LockedWords, StopWords } from "./next-stop-words";
import { noteReviewStart, useReviewLine } from "./review-intro";
import { useSessionQueueAside } from "./session-queue";
import { getSessionQueue } from "./session-queue-rows";
import { type DayStep, type LessonReadiness, type NextStartAvailability } from "./session-types";
import { type StoryEnd } from "./story/story";
import { StoryFrame } from "./story/story-frame";
import { NamedStudyBlockSkipMenu } from "./study-block-skip-menu";
import { useBlockDetail } from "./use-block-copy";
import { useNextStop } from "./use-next-stop";
import { useSessionAction } from "./use-session-action";

/** `notStarted`: the learner asked for the lesson and the run they started hasn't taken it yet. */
export type NextStopLesson = "failed" | "notStarted" | "ready" | "writing";

export type NextStopActions = {
  skip?: (block: DayStep) => Promise<void>;
  refresh: () => void;
  readLesson?: (lessonId: string) => Promise<LessonReadiness | null>;
  start: (step: DayStep) => Promise<boolean>;
  stop: () => Promise<boolean>;
};

export type NextStopTap = {
  focus: boolean;
  /** `waiting`: the tap only brought the step here, and it starts when the learner taps Start. */
  state: "failed" | "opening" | "waiting";
  /** `Date.now()` of the tap. */
  tappedAt: number;
};

function getBarState({ failed, isReady }: { failed: boolean; isReady: boolean }) {
  if (failed) {
    return "failed";
  }

  return isReady ? "ready" : "waiting";
}

function DayLine({
  arrives,
  blocks,
  nextPosition,
  state,
}: {
  arrives: boolean;
  blocks: readonly DayStep[];
  nextPosition: number;
  state: React.ComponentProps<typeof StopsLine>["state"];
}) {
  const t = useExtracted();
  const day = getDayStops({ blocks, nextPosition });

  return (
    <StageObject>
      <StopsLine
        arrives={arrives}
        label={t(
          "{done, plural, =0 {# of {total} done today} one {# of {total} done today} other {# of {total} done today}}",
          { done: day.done, total: String(day.stops.length) },
        )}
        next={day.next}
        state={state}
        stops={day.stops}
      />
    </StageObject>
  );
}

/**
 * Up next: the day as a line of stops with the next one large, its kind and minutes, its title and
 * one sentence, and one Start; "Stop for today" is in the header's menu. It's the last screen of the story after a
 * task (`story`), and the session's screen on its own. The wait for a lesson being written, a
 * write that failed and a cap that holds the next lesson are the same screen, shown before any tap.
 */
export function NextStop({
  goalId,
  actions,
  alternative,
  availability = null,
  block,
  blocks,
  exitHref,
  extra,
  generationId,
  hosted = false,
  lesson,
  lessonKind = "lesson",
  minutesLeft,
  notWritten,
  sessionBar,
  story = null,
  tap = null,
  warmUp = null,
}: {
  goalId: string;
  actions: NextStopActions;
  alternative: DayStep | null;
  /** Whether the next start is admitted, as the queue said with the result before it. */
  availability?: NextStartAvailability | null;
  block: DayStep;
  blocks: readonly DayStep[];
  exitHref: string;
  /** The one row a task's end adds under the next stop: an offer to check the learner's level. */
  extra?: React.ReactNode;
  generationId: string | null;
  /** `StoryFrame`'s `hosted`. */
  hosted?: boolean;
  lesson: NextStopLesson;
  lessonKind?: LessonKind;
  minutesLeft: number;
  notWritten: LessonNotWritten | null;
  sessionBar: { completed: number; total: number };
  /** The story this screen ends, for its dots and the way back to its earned screens. */
  story?: StoryEnd | null;
  tap?: NextStopTap | null;
  warmUp?: WarmUpDeck | null;
}) {
  const detail = useBlockDetail();

  const stop = useNextStop({
    actions,
    availability,
    block,
    generationId,
    goalId,
    lesson,
    notWritten,
    tap,
    warmUp,
  });

  const { failed, isReady, limit, readiness, refused } = stop;
  const line = useReviewLine({ block, detail: detail(block), goalId });
  const rows = getSessionQueue({ blocks, nextPosition: block.position });
  const aside = useSessionQueueAside({ left: minutesLeft, rows });
  const arrives = Boolean(story?.arrives);
  const stopDay = useSessionAction({ action: actions.stop });
  const barState = getBarState({ failed, isReady });

  const start = (step: DayStep) => {
    noteReviewStart({ block: step, goalId });
    return actions.start(step);
  };

  const starting = useNextStopStart({
    alternative,
    block,
    limited: Boolean(limit),
    start,
    state: barState,
    stopping: stopDay.isPending,
    tap,
  });

  const bar = (
    <NextStopActionBar
      alternative={alternative}
      block={block}
      limit={limit}
      notWritten={refused}
      start={starting}
      state={barState}
      stopDay={stopDay}
      story={story}
      tap={tap}
      written={stop.written}
    />
  );

  const menu = (
    <NamedStudyBlockSkipMenu
      block={block}
      onSelect={tap?.state === "opening" ? undefined : actions.skip}
      onStop={sessionBar.completed > 0 ? stopDay.run : undefined}
      stopDisabled={starting.busy || stopDay.isPending}
    />
  );

  return (
    <WaitScreen deck={stop.deck} goalId={goalId} hold={stop.hold} surface="lessonWait">
      <StoryFrame
        aside={aside}
        bar={bar}
        dots={story?.dots ?? null}
        exitHref={exitHref}
        headerEnd={menu}
        hosted={hosted}
      >
        <CelebrationScope play={arrives}>
          <Stage align="start" data-slot="next-stop">
            <DayLine
              arrives={arrives}
              blocks={blocks}
              nextPosition={block.position}
              state={stop.stop}
            />

            {limit ? (
              <LockedWords alternative={alternative} block={block} limit={limit} start={starting} />
            ) : (
              <StopWords
                block={block}
                extra={extra}
                failed={failed}
                isReady={isReady}
                line={line}
                written={stop.written}
              >
                {!isReady && refused && (
                  <NotWritten actions={actions} block={block} reason={refused} />
                )}

                {stop.showsWait && (
                  <Waiting
                    actions={actions}
                    barHasMainAction={alternative !== null}
                    block={block}
                    failed={false}
                    generationId={readiness.generationId}
                    kind={lessonKind}
                    lesson={stop.shown}
                    onInterrupted={readiness.check}
                    onRunStopped={readiness.runStopped}
                  />
                )}
              </StopWords>
            )}
          </Stage>
        </CelebrationScope>
      </StoryFrame>
    </WaitScreen>
  );
}
