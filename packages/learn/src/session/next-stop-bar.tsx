"use client";

import { useExtracted } from "next-intl";
import { useLayoutEffect, useRef, useState } from "react";
import { type LessonLimit, LimitMainLink } from "../_components/help-limit-notice";
import { type LessonNotWritten } from "../_components/lesson-not-written-notice";
import { OpeningWaitLine } from "../_components/opening-wait-line";
import { QuestionActions, QuestionBack, QuestionMainAction } from "../_components/question-actions";
import { ChangeSaveError } from "../_components/save-error";
import { TaskActionBar } from "../_components/task-layout";
import { isFocusLost } from "../_utils/is-focus-lost";
import { useSlowWait } from "../_utils/use-slow-wait";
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

  return step.status === "active"
    ? t("Continue")
    : t({
        description: "[start-button] Button that starts a learning activity.",
        message: "Start",
      });
}

function StartButton({
  busy,
  disabled,
  failed,
  focus,
  onStart,
  step,
}: {
  busy: boolean;
  disabled: boolean;
  failed: boolean;
  focus: boolean;
  onStart: () => void;
  step: DayStep;
}) {
  const label = useStartLabel({ failed, step });
  const ref = useTapFocus(focus);

  return (
    <QuestionMainAction
      action="start"
      busy={busy}
      disabled={disabled}
      enter="host"
      onPress={onStart}
      ref={ref}
    >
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
  tap,
}: {
  actions: NextStopActions;
  block: DayStep;
  isReady: boolean;
  /** "Stop for today" is on its way, so Start no longer answers: the bar takes the learner one way. */
  stopping: boolean;
  tap: NextStopTap | null;
}) {
  const opening = tap?.state === "opening";

  const start = useSessionAction({
    action: () => actions.start(block),
    enterKey: isReady && !opening && !stopping,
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

  return { busy, failed, run: stopping ? ignore : start.run, stopping, wait };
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
  quiz,
}: {
  actions: NextStopActions;
  alternative: DayStep | null;
  block: DayStep;
  focus: boolean;
  limit: LessonLimit | null;
  start: ReturnType<typeof useStartState>;
  state: "failed" | "ready" | "waiting";
  quiz: React.ReactNode;
}) {
  if (limit) {
    return <LimitMainLink limit={limit} />;
  }

  if (state !== "waiting") {
    return (
      <StartButton
        busy={start.busy}
        disabled={start.stopping}
        failed={state === "failed"}
        focus={focus}
        onStart={start.run}
        step={block}
      />
    );
  }

  return alternative ? <AlternativeButton actions={actions} alternative={alternative} /> : quiz;
}

/**
 * Up next's bar: back into the story and one way on. "Stop for today" is the header menu's
 * (`stopDay`), so the bar only says when it failed and holds Start while it runs.
 */
export function NextStopActionBar({
  actions,
  alternative,
  block,
  limit,
  notWritten,
  state,
  stopDay,
  story,
  tap,
  written,
}: {
  actions: NextStopActions;
  alternative: DayStep | null;
  block: DayStep;
  limit: LessonLimit | null;
  notWritten: LessonNotWritten | null;
  state: "failed" | "ready" | "waiting";
  stopDay: { failed: boolean; isPending: boolean };
  story: StoryEnd | null;
  tap: NextStopTap | null;
  written: boolean;
}) {
  const start = useStartState({
    actions,
    block,
    isReady: state !== "waiting",
    stopping: stopDay.isPending,
    tap,
  });

  const { slotShown } = useWaitScreen();

  const quiz = state === "waiting" && !limit && !notWritten && slotShown && (
    <WaitSlot enterKey={!alternative} />
  );

  const hasNote = start.failed || stopDay.failed || start.wait !== "none";

  return (
    <TaskActionBar
      note={
        hasNote && (
          <BarNote startFailed={start.failed} stopFailed={stopDay.failed} wait={start.wait} />
        )
      }
    >
      <QuestionActions
        back={story?.back && <QuestionBack onClick={story.back} />}
        secondary={alternative && quiz}
        stackSecondary
      >
        <MainPlace
          actions={actions}
          alternative={alternative}
          block={block}
          focus={Boolean(tap?.focus) || written}
          limit={limit}
          start={start}
          state={state}
          quiz={quiz}
        />
      </QuestionActions>
    </TaskActionBar>
  );
}
