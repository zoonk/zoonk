"use client";

import { type WarmUpDeck } from "@zoonk/core/library/warm-ups/warm-up-contract";
import { type HeldStart } from "@zoonk/core/sessions/next-hold-contract";
import { Button } from "@zoonk/ui/components/button";
import { CelebrationScope } from "@zoonk/ui/hooks/use-celebration";
import { useExtracted } from "next-intl";
import { type LearnKind } from "../_components/kind-tile";
import { type LessonNotWritten } from "../_components/lesson-not-written-notice";
import { LessonSkeleton } from "../_components/lesson-skeleton";
import { ChangeSaveError } from "../_components/save-error";
import { Stage, StageObject } from "../_components/stage";
import { StopsLine } from "../_components/stops-line";
import { QuestionSkeleton, TaskBody } from "../_components/task-layout";
import { type FollowedRunProps } from "../generation/generation-follower";
import { type LessonKind } from "../generation/generation-kinds";
import { type TaskFrameAside } from "../shell/task-frame";
import { WaitScreen } from "../wait/wait-screen";
import { NextStopActionBar, useNextStopStart } from "./next-stop-bar";
import { type StopWritingKind } from "./next-stop-steps";
import { NotWritten, Waiting } from "./next-stop-wait";
import { LockedWords, StopWords } from "./next-stop-words";
import { type LessonReadiness } from "./session-types";
import { type StoryEnd } from "./story/story";
import { StoryFrame } from "./story/story-frame";
import { useKindName } from "./use-kind-name";
import { useNextStop } from "./use-next-stop";
import { useSessionAction } from "./use-session-action";

/** `notStarted`: the learner asked for the lesson and the run they started hasn't taken it yet. */
export type NextStopLesson = "failed" | "notStarted" | "ready" | "writing";

/** The next stop as its screen draws it. */
export type NextStopView = {
  /** More about this kind of stop, behind a row under its line. */
  about?: React.ReactNode;
  defer?: () => Promise<boolean>;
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

/** A stop other than a lesson whose content is being written: a fight's questions, a mock's paper, an essay's question. */
export type NextStopWriting = {
  kind: StopWritingKind;
  /** The run ended, written or not: Start then takes what there is. */
  onEnded: () => void;
  /** Finds the run, where the start that asked for it couldn't name it. */
  readRun?: FollowedRunProps["readGenerationId"];
};

/** What the screen that opens Up next hands it unchanged. */
export type NextStopFacts = {
  /** The limit holding the next lesson, known before any tap. */
  availability?: HeldStart | null;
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
  warmUp?: WarmUpDeck | null;
  writing?: NextStopWriting | null;
};

function getBarState({ failed, isReady }: { failed: boolean; isReady: boolean }) {
  if (failed) {
    return "failed";
  }

  return isReady ? "ready" : "waiting";
}

/** Whose run the wait follows: the lesson's, which readiness judges, or the stop's own. */
function getFollowed({
  lessonKind,
  readiness,
  refresh,
  writing,
}: {
  lessonKind: LessonKind;
  readiness: ReturnType<typeof useNextStop>["readiness"];
  refresh: () => void;
  writing: NextStopWriting | null;
}) {
  return writing
    ? {
        kind: writing.kind,
        onReady: writing.onEnded,
        onRunStopped: writing.onEnded,
        readRun: writing.readRun,
      }
    : { kind: lessonKind, onReady: refresh, onRunStopped: readiness.runEnded };
}

function MoveButton({
  move,
  disabled,
}: {
  move: ReturnType<typeof useSessionAction>;
  disabled: boolean;
}) {
  const t = useExtracted();

  return (
    <div>
      <Button variant="outline" disabled={disabled} busy={move.isPending} onClick={move.run}>
        {t({
          description:
            "[button] Puts off the mock exam that comes next: it comes back later in the learner's plan.",
          id: "putOffMock",
          message: "Later",
        })}
      </Button>
      {move.failed && <ChangeSaveError />}
    </div>
  );
}

function openingBody(kind: LearnKind, opening: boolean) {
  if (!opening || (kind !== "lesson" && kind !== "review" && kind !== "practice")) {
    return null;
  }

  return (
    <TaskBody aria-busy="true" className="min-h-0 overflow-y-auto">
      {kind === "lesson" ? <LessonSkeleton /> : <QuestionSkeleton />}
    </TaskBody>
  );
}

/**
 * Up next: a line of stops with the next one large, its minutes, its title and one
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
  menu,
  notWritten,
  stop,
  story = null,
  warmUp = null,
  writing = null,
}: NextStopFacts & {
  actions: {
    readLesson?: (lessonId: string) => Promise<LessonReadiness | null>;
    refresh: () => void;
  };
  alternative: NextStopAlternative | null;
  aside: TaskFrameAside;
  line: Pick<React.ComponentProps<typeof StopsLine>, "label" | "onward" | "stops">;
  /** The stop's own menu. */
  menu: React.ReactNode;
  stop: NextStopView;
}) {
  const shown = useNextStop({
    actions,
    availability,
    generationId,
    goalId,
    lesson,
    notWritten,
    stop,
    warmUp,
  });

  const { failed, isReady, limit, readiness, refused } = shown;
  const kindName = useKindName();
  const kind = kindName(stop.kind);
  const label = limit || kind === stop.title ? line.label : `${line.label} · ${kind}`;
  const arrives = Boolean(story?.arrives);
  const barState = getBarState({ failed, isReady });

  const move = useSessionAction({ action: stop.defer ?? (() => Promise.resolve(false)) });

  const starting = useNextStopStart({
    alternative,
    limited: Boolean(limit),
    moving: move.isPending,
    state: barState,
    stop,
  });

  const opening = openingBody(stop.kind, starting.busy && isReady);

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
            story={story}
            written={shown.written}
          />
        }
        dots={story?.dots ?? null}
        exitHref={exitHref}
        headerEnd={menu}
        hosted={hosted}
      >
        {opening ?? (
          <CelebrationScope play={arrives}>
            <Stage align="start" data-slot="next-stop">
              <StageObject>
                <StopsLine {...line} arrives={arrives} label={label} state={shown.state} />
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
                      lesson={shown.shown}
                      onInterrupted={readiness.check}
                      start={stop.start}
                      {...getFollowed({ lessonKind, readiness, refresh: actions.refresh, writing })}
                    />
                  )}
                  {stop.defer && <MoveButton move={move} disabled={starting.busy} />}
                </StopWords>
              )}
            </Stage>
          </CelebrationScope>
        )}
      </StoryFrame>
    </WaitScreen>
  );
}
