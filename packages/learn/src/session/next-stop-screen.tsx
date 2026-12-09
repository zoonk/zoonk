"use client";

import { type WarmUpDeck } from "@zoonk/core/library/warm-ups/warm-up-contract";
import { CelebrationScope } from "@zoonk/ui/hooks/use-celebration";
import { type LearnKind } from "../_components/kind-tile";
import { type LessonNotWritten } from "../_components/lesson-not-written-notice";
import { Stage, StageObject } from "../_components/stage";
import { StopsLine } from "../_components/stops-line";
import { type LessonKind } from "../generation/generation-kinds";
import { type TaskFrameAside } from "../shell/task-frame";
import { WaitScreen } from "../wait/wait-screen";
import { NextStopActionBar, useNextStopStart } from "./next-stop-bar";
import { NotWritten, Waiting } from "./next-stop-wait";
import { LockedWords, StopWords } from "./next-stop-words";
import { type LessonReadiness, type NextStartAvailability } from "./session-types";
import { type StoryEnd } from "./story/story";
import { StoryFrame } from "./story/story-frame";
import { useNextStop } from "./use-next-stop";

/** `notStarted`: the learner asked for the lesson and the run they started hasn't taken it yet. */
export type NextStopLesson = "failed" | "notStarted" | "ready" | "writing";

export type NextStopTap = {
  focus: boolean;
  /** `waiting`: the tap only brought the step here, and it starts when the learner taps Start. */
  state: "failed" | "opening" | "waiting";
  /** `Date.now()` of the tap. */
  tappedAt: number;
};

/** The next stop as its screen draws it. */
export type NextStopView = {
  /** More about this kind of stop, behind a row under its line. */
  about?: React.ReactNode;
  id: number | string;
  kind: LearnKind;
  lessonId: string | null;
  line: string | null;
  minutes: number | null;
  start: () => Promise<boolean>;
  started: boolean;
  title: string;
};

/** What the learner can do while the next lesson waits; `action` is the button that starts it. */
export type NextStopAlternative = Pick<NextStopView, "kind" | "minutes" | "start" | "title"> & {
  action: string;
};

/** What each way to reach Up next (a set, the old day) hands its screen unchanged. */
export type NextStopFacts = {
  /** Whether the next start is admitted, as the queue said with the result before it. */
  availability?: NextStartAvailability | null;
  exitHref: string;
  /** The one row a task's end adds under the next stop: an offer to check the learner's level. */
  extra?: React.ReactNode;
  generationId: string | null;
  goalId: string;
  /** `StoryFrame`'s `hosted`. */
  hosted?: boolean;
  lesson: NextStopLesson;
  lessonKind?: LessonKind;
  notWritten: LessonNotWritten | null;
  /** The story this screen ends, for its dots and the way back to its earned screens. */
  story?: StoryEnd | null;
  tap?: NextStopTap | null;
  warmUp?: WarmUpDeck | null;
};

function getBarState({ failed, isReady }: { failed: boolean; isReady: boolean }) {
  if (failed) {
    return "failed";
  }

  return isReady ? "ready" : "waiting";
}

const NOT_STOPPING = { failed: false, isPending: false };

/**
 * Up next: a line of stops with the next one large, its kind and minutes, its title and one
 * sentence, and one Start. The wait for a lesson being written, a write that failed and a cap that
 * holds the next lesson are the same screen, shown before any tap.
 */
export function NextStopScreen({
  actions,
  alternative,
  aside,
  availability = null,
  exitHref,
  extra,
  generationId,
  goalId,
  hosted = false,
  lesson,
  lessonKind = "lesson",
  line,
  notWritten,
  renderMenu,
  stop,
  stopDay = NOT_STOPPING,
  story = null,
  tap = null,
  warmUp = null,
}: NextStopFacts & {
  actions: {
    readLesson?: (lessonId: string) => Promise<LessonReadiness | null>;
    refresh: () => void;
  };
  alternative: NextStopAlternative | null;
  aside: TaskFrameAside;
  line: Pick<React.ComponentProps<typeof StopsLine>, "label" | "onward" | "stops">;
  /** The stop's own menu; `busy` while it's starting. */
  renderMenu: (start: { busy: boolean }) => React.ReactNode;
  stop: NextStopView;
  /** "Stop for today", which only the old day has. */
  stopDay?: { failed: boolean; isPending: boolean };
}) {
  const shown = useNextStop({
    actions,
    availability,
    generationId,
    goalId,
    lesson,
    notWritten,
    stop,
    tap,
    warmUp,
  });

  const { failed, isReady, limit, readiness, refused } = shown;
  const arrives = Boolean(story?.arrives);
  const barState = getBarState({ failed, isReady });

  const starting = useNextStopStart({
    alternative,
    limited: Boolean(limit),
    state: barState,
    stop,
    stopping: stopDay.isPending,
    tap,
  });

  return (
    <WaitScreen deck={shown.deck} goalId={goalId} hold={shown.hold} surface="lessonWait">
      <StoryFrame
        aside={aside}
        bar={
          <NextStopActionBar
            alternative={alternative}
            limit={limit}
            notWritten={refused}
            start={starting}
            started={stop.started}
            state={barState}
            stopFailed={stopDay.failed}
            story={story}
            tap={tap}
            written={shown.written}
          />
        }
        dots={story?.dots ?? null}
        exitHref={exitHref}
        headerEnd={renderMenu({ busy: starting.busy })}
        hosted={hosted}
      >
        <CelebrationScope play={arrives}>
          <Stage align="start" data-slot="next-stop">
            <StageObject>
              <StopsLine {...line} arrives={arrives} state={shown.state} />
            </StageObject>

            {limit ? (
              <LockedWords alternative={alternative} limit={limit} start={starting} stop={stop} />
            ) : (
              <StopWords
                extra={extra}
                failed={failed}
                isReady={isReady}
                stop={stop}
                written={shown.written}
              >
                {!isReady && refused && <NotWritten reason={refused} start={stop.start} />}

                {shown.showsWait && (
                  <Waiting
                    barHasMainAction={alternative !== null}
                    failed={false}
                    generationId={readiness.generationId}
                    kind={lessonKind}
                    lesson={shown.shown}
                    onInterrupted={readiness.check}
                    onReady={actions.refresh}
                    onRunStopped={readiness.runStopped}
                    start={stop.start}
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
