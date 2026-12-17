"use client";

import { useExtracted } from "next-intl";
import { useLayoutEffect, useRef } from "react";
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
import { type NextStopAlternative, type NextStopView } from "./next-stop-screen";
import { PracticeInstead } from "./practice-instead";
import { type StoryEnd } from "./story/story";
import { SkipAction } from "./study-block-skip-menu";
import { useSessionAction } from "./use-session-action";

function useFocusWhenWritten(focus: boolean) {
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
  const ref = useFocusWhenWritten(focus);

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

export function useNextStopStart({
  alternative,
  limited,
  moving,
  state,
  stop,
}: {
  alternative: NextStopAlternative | null;
  limited: boolean;
  moving: boolean;
  state: "failed" | "ready" | "waiting";
  stop: NextStopView;
}) {
  const shown = state === "waiting" ? (alternative ?? stop) : stop;

  const start = useSessionAction({
    action: async () => moving || shown.start(),
    enterKey: !moving && !limited && (state !== "waiting" || alternative !== null),
    secondary: state === "ready" && !limited ? stop.practice : undefined,
  });

  const wait = useSlowWait(start.isPending);

  return {
    busy: start.primaryPending,
    failed: start.failed,
    moving,
    practice: start.secondary,
    run: start.run,
    wait,
  };
}

function BarNote({
  startFailed,
  wait,
}: {
  startFailed: boolean;
  wait: React.ComponentProps<typeof OpeningWaitLine>["wait"];
}) {
  const t = useExtracted();

  return (
    <>
      {startFailed && (
        <ChangeSaveError>{t("We couldn’t open this step. Try again.")}</ChangeSaveError>
      )}
      <OpeningWaitLine wait={wait} />
    </>
  );
}

/**
 * What the bar's main place holds: the cap's way on, Start, or the wait's own step. A wait with no
 * step keeps Start in its place, disabled, so the screen holds still as the stop gets ready.
 */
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

  if (state === "waiting" && alternative) {
    return (
      <EnterButton disabled={start.moving} busy={start.busy} enter="host" onClick={start.run}>
        {alternative.action}
      </EnterButton>
    );
  }

  return (
    quiz || (
      <StartButton
        busy={start.busy}
        disabled={start.moving || state === "waiting" || Boolean(start.practice?.isPending)}
        failed={state === "failed"}
        focus={focus}
        onStart={start.run}
        started={started}
      />
    )
  );
}

/** Up next's bar: back into the story and one way on. */
export function NextStopActionBar({
  alternative,
  limit,
  notWritten,
  skip,
  start,
  started,
  state,
  story,
  written,
}: {
  alternative: NextStopAlternative | null;
  limit: LessonLimit | null;
  notWritten: LessonNotWritten | null;
  skip?: () => Promise<void>;
  start: ReturnType<typeof useNextStopStart>;
  started: boolean;
  state: "failed" | "ready" | "waiting";
  story: StoryEnd | null;
  written: boolean;
}) {
  const { slotShown } = useWaitScreen();

  const quiz = state === "waiting" && !limit && !notWritten && slotShown && (
    <WaitSlot enterKey={!alternative} />
  );

  const skips = state === "failed" && skip && !limit;

  const second = start.practice ? (
    <PracticeInstead action={start.practice} disabled={start.busy} />
  ) : (
    skips && <SkipAction disabled={start.busy} skip={skip} />
  );

  const hasNote = start.failed || start.wait !== "none";

  return (
    <TaskActionBar note={hasNote && <BarNote startFailed={start.failed} wait={start.wait} />}>
      <QuestionActions
        back={story?.back && <QuestionBack onClick={story.back} />}
        secondary={second || (alternative && quiz)}
        stackSecondary={!second}
      >
        <MainPlace
          alternative={alternative}
          focus={written}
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
