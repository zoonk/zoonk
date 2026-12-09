"use client";

import { useExtracted } from "next-intl";
import { useLayoutEffect, useRef, useState } from "react";
import { EnterButton } from "../_components/enter-button";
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
import { type NextStopAlternative, type NextStopTap, type NextStopView } from "./next-stop-screen";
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

function useStartLabel({ failed, started }: { failed: boolean; started: boolean }): string {
  const t = useExtracted();

  if (failed) {
    return t("Try again");
  }

  return started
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
  started,
}: {
  busy: boolean;
  disabled: boolean;
  failed: boolean;
  focus: boolean;
  onStart: () => void;
  started: boolean;
}) {
  const label = useStartLabel({ failed, started });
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

export function useNextStopStart({
  alternative,
  limited,
  state,
  stop,
  stopping,
  tap,
}: {
  alternative: NextStopAlternative | null;
  limited: boolean;
  state: "failed" | "ready" | "waiting";
  stop: NextStopView;
  /** "Stop for today" is on its way, so Start no longer answers: the bar takes the learner one way. */
  stopping: boolean;
  tap: NextStopTap | null;
}) {
  const opening = tap?.state === "opening";
  const shown = state === "waiting" ? (alternative ?? stop) : stop;

  const start = useSessionAction({
    action: () => shown.start(),
    enterKey: !limited && !opening && !stopping && (state !== "waiting" || alternative !== null),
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

  return { busy, failed, run: opening || stopping ? ignore : start.run, stopping, wait };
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
  alternative,
  focus,
  limit,
  quiz,
  start,
  started,
  state,
}: {
  alternative: NextStopAlternative | null;
  focus: boolean;
  limit: LessonLimit | null;
  quiz: React.ReactNode;
  start: ReturnType<typeof useNextStopStart>;
  started: boolean;
  state: "failed" | "ready" | "waiting";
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
        started={started}
      />
    );
  }

  return alternative ? (
    <EnterButton busy={start.busy} disabled={start.stopping} enter="host" onClick={start.run}>
      {alternative.action}
    </EnterButton>
  ) : (
    quiz
  );
}

/**
 * Up next's bar: back into the story and one way on. "Stop for today" is the old day's menu item,
 * so the bar only says when it failed (`stopFailed`) and holds Start while it runs.
 */
export function NextStopActionBar({
  alternative,
  limit,
  notWritten,
  start,
  started,
  state,
  stopFailed,
  story,
  tap,
  written,
}: {
  alternative: NextStopAlternative | null;
  limit: LessonLimit | null;
  notWritten: LessonNotWritten | null;
  start: ReturnType<typeof useNextStopStart>;
  started: boolean;
  state: "failed" | "ready" | "waiting";
  stopFailed: boolean;
  story: StoryEnd | null;
  tap: NextStopTap | null;
  written: boolean;
}) {
  const { slotShown } = useWaitScreen();

  const quiz = state === "waiting" && !limit && !notWritten && slotShown && (
    <WaitSlot enterKey={!alternative} />
  );

  const hasNote = start.failed || stopFailed || start.wait !== "none";

  return (
    <TaskActionBar
      note={
        hasNote && <BarNote startFailed={start.failed} stopFailed={stopFailed} wait={start.wait} />
      }
    >
      <QuestionActions
        back={story?.back && <QuestionBack onClick={story.back} />}
        secondary={alternative && quiz}
        stackSecondary
      >
        <MainPlace
          alternative={alternative}
          focus={Boolean(tap?.focus) || written}
          limit={limit}
          quiz={quiz}
          start={start}
          started={started}
          state={state}
        />
      </QuestionActions>
    </TaskActionBar>
  );
}
