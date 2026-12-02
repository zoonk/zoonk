"use client";

import { useExtracted } from "next-intl";
import { useLayoutEffect, useRef, useState } from "react";
import { type LessonLimit, LimitMainLink } from "../_components/help-limit-notice";
import { type LessonNotWritten } from "../_components/lesson-not-written-notice";
import { OpeningWaitLine } from "../_components/opening-wait-line";
import {
  QuestionActions,
  QuestionBack,
  QuestionMainAction,
  QuestionSecondAction,
} from "../_components/question-actions";
import { ChangeSaveError } from "../_components/save-error";
import { TaskActionBar } from "../_components/task-layout";
import { isFocusLost } from "../_utils/is-focus-lost";
import { useSlowWait } from "../_utils/use-slow-wait";
import { SCREEN_STEADY_MS } from "../_utils/use-steady";
import { WaitSlot, useWaitScreen } from "../wait/wait-screen";
import { StopFailed } from "./action-failed";
import { type NextStopActions, type NextStopTap } from "./next-stop";
import { AlternativeButton } from "./next-stop-wait";
import { type DayStep } from "./session-types";
import { type StoryEnd } from "./story/story";
import { useSessionAction } from "./use-session-action";

function useTapFocus(focus: boolean) {
  const ref = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    if (focus && isFocusLost(document.activeElement)) {
      ref.current?.focus({ preventScroll: true });
    }
  }, [focus]);

  return ref;
}

function useStartLabel({ failed, step }: { failed: boolean; step: DayStep }): string {
  const t = useExtracted();

  if (failed) {
    return t("Try again");
  }

  return step.status === "active" ? t("Continue") : t("Start");
}

function StartButton({
  busy,
  failed,
  focus,
  onStart,
  step,
}: {
  busy: boolean;
  failed: boolean;
  focus: boolean;
  onStart: () => void;
  step: DayStep;
}) {
  const label = useStartLabel({ failed, step });
  const ref = useTapFocus(focus);

  return (
    <QuestionMainAction action="start" busy={busy} enter="host" onPress={onStart} ref={ref}>
      {label}
    </QuestionMainAction>
  );
}

function ignore() {
  return false;
}

function useStartState({
  actions,
  block,
  isReady,
  stopping,
  story,
  tap,
}: {
  actions: NextStopActions;
  block: DayStep;
  isReady: boolean;
  /** "Stop for today" is on its way, so Start no longer answers: the bar takes the learner one way. */
  stopping: boolean;
  story: StoryEnd | null;
  tap: NextStopTap | null;
}) {
  const opening = tap?.state === "opening";

  const start = useSessionAction({
    action: () => actions.start(block),
    enterKey: isReady && !opening && !stopping,
    // After a story's Continue, Start stands where that button was.
    steadyMs: story?.arrives ? SCREEN_STEADY_MS : 0,
  });

  const busy = start.isPending || opening;
  const failed = start.failed || (tap?.state === "failed" && !start.isPending && !opening);

  // The tap's wait goes on through what opens the step after it, so its line neither starts over
  // nor blinks when the tap hands over.
  const [tappedAt, setTappedAt] = useState<number>();

  if (opening && tappedAt !== tap.tappedAt) {
    setTappedAt(tap.tappedAt);
  } else if (!busy && tappedAt !== undefined) {
    setTappedAt(undefined);
  }

  const wait = useSlowWait(busy, { since: opening ? tap.tappedAt : tappedAt });

  return { busy, failed, run: stopping ? ignore : start.run, wait };
}

function BarNote({
  startFailed,
  stopFailed,
  wait,
}: {
  startFailed: boolean;
  stopFailed: boolean;
  wait: React.ComponentProps<typeof OpeningWaitLine>["wait"];
}) {
  const t = useExtracted();

  return (
    <>
      {startFailed && (
        <ChangeSaveError>{t("We couldn't open this step. Try again.")}</ChangeSaveError>
      )}
      {stopFailed && <StopFailed />}
      <OpeningWaitLine wait={wait} />
    </>
  );
}

/** What the bar's main place holds: the cap's way on, Start, or the wait's own step. */
function MainPlace({
  actions,
  alternative,
  block,
  focus,
  limit,
  start,
  state,
  waitsForLesson,
}: {
  actions: NextStopActions;
  alternative: DayStep | null;
  block: DayStep;
  focus: boolean;
  limit: LessonLimit | null;
  start: ReturnType<typeof useStartState>;
  state: "failed" | "ready" | "waiting";
  waitsForLesson: boolean;
}) {
  const { slotShown } = useWaitScreen();

  if (limit) {
    return <LimitMainLink limit={limit} />;
  }

  if (state !== "waiting") {
    return (
      <StartButton
        busy={start.busy}
        failed={state === "failed"}
        focus={focus}
        onStart={start.run}
        step={block}
      />
    );
  }

  return (
    <>
      {waitsForLesson && slotShown && <WaitSlot enterKey={!alternative} />}
      {alternative && <AlternativeButton actions={actions} alternative={alternative} />}
    </>
  );
}

/** Up next's bar: back into the story, "Stop for today" once the day has begun, and one way on. */
export function NextStopActionBar({
  actions,
  alternative,
  block,
  canStop,
  limit,
  notWritten,
  state,
  story,
  tap,
  written,
}: {
  actions: NextStopActions;
  alternative: DayStep | null;
  block: DayStep;
  canStop: boolean;
  limit: LessonLimit | null;
  notWritten: LessonNotWritten | null;
  state: "failed" | "ready" | "waiting";
  story: StoryEnd | null;
  tap: NextStopTap | null;
  written: boolean;
}) {
  const t = useExtracted();
  // The story's Continue stood where these are, so a second tap meant for it never stops the day.
  const stop = useSessionAction({ action: actions.stop, steadyMs: SCREEN_STEADY_MS });

  const start = useStartState({
    actions,
    block,
    isReady: state !== "waiting",
    stopping: stop.isPending,
    story,
    tap,
  });

  const hasNote = start.failed || stop.failed || start.wait !== "none";

  return (
    <TaskActionBar
      note={
        hasNote && <BarNote startFailed={start.failed} stopFailed={stop.failed} wait={start.wait} />
      }
    >
      <QuestionActions>
        {story?.back && <QuestionBack onClick={story.back} />}

        {canStop && (
          <QuestionSecondAction busy={stop.isPending} disabled={start.busy} onClick={stop.run}>
            {t("Stop for today")}
          </QuestionSecondAction>
        )}

        <MainPlace
          actions={actions}
          alternative={alternative}
          block={block}
          focus={Boolean(tap?.focus) || written}
          limit={limit}
          start={start}
          state={state}
          waitsForLesson={!notWritten}
        />
      </QuestionActions>
    </TaskActionBar>
  );
}
