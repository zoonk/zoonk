"use client";

import { useExtracted } from "next-intl";
import { useLayoutEffect, useRef } from "react";
import { EnterButton } from "../_components/enter-button";
import { type LessonLimit, LimitLogInLink, LimitMainLink } from "../_components/help-limit-notice";
import { type LearnKind } from "../_components/kind-tile";
import { OpeningWaitLine } from "../_components/opening-wait-line";
import { QuestionActions, QuestionBack, QuestionMainAction } from "../_components/question-actions";
import { ChangeSaveError } from "../_components/save-error";
import { TaskActionBar } from "../_components/task-layout";
import { isFocusLost } from "../_utils/is-focus-lost";
import { type PressGuard, usePressGuard } from "../_utils/use-press-guard";
import { useSlowWait } from "../_utils/use-slow-wait";
import { usePlaysReadyLessons } from "../ready-lessons/ready-lessons-context";
import { PlayLessonNowButton } from "../ready-lessons/ready-lessons-sheet";
import { type NextStopAlternative, type NextStopView } from "./next-stop-screen";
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

function useStartLabel({
  failed,
  kind,
  started,
}: {
  failed: boolean;
  kind: LearnKind;
  started: boolean;
}): string {
  const t = useExtracted();

  if (failed) {
    return t("Try again");
  }

  if (started) {
    return t("Continue");
  }

  return kind === "challenge"
    ? t({ description: "Button that starts the fight with the Trickster.", message: "Fight" })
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
  kind,
  onStart,
  pressGuard,
  started,
}: {
  busy: boolean;
  disabled: boolean;
  failed: boolean;
  focus: boolean;
  kind: LearnKind;
  onStart: () => void;
  pressGuard: PressGuard;
  started: boolean;
}) {
  const label = useStartLabel({ failed, kind, started });
  const ref = useFocusWhenWritten(focus);

  return (
    <QuestionMainAction
      action="start"
      busy={busy}
      disabled={disabled}
      enter="host"
      onPress={onStart}
      ref={ref}
      {...pressGuard}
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
  });

  const wait = useSlowWait(start.isPending);

  return { busy: start.isPending, failed: start.failed, moving, run: start.run, wait };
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
 * What the bar's main place holds: the cap's way on, Start, or the wait's own step: another stop, or
 * a lesson to play meanwhile. A wait with no step keeps Start in its place, disabled, so the screen
 * holds still as the stop gets ready.
 */
function MainPlace({
  alternative,
  focus,
  kind,
  limit,
  offersLessons,
  pressGuard,
  start,
  started,
  state,
}: {
  alternative: NextStopAlternative | null;
  focus: boolean;
  kind: LearnKind;
  limit: LessonLimit | null;
  offersLessons: boolean;
  pressGuard: PressGuard;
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

  if (offersLessons) {
    return <PlayLessonNowButton />;
  }

  return (
    <StartButton
      busy={start.busy}
      disabled={start.moving || state === "waiting"}
      failed={state === "failed"}
      focus={focus}
      kind={kind}
      onStart={start.run}
      pressGuard={pressGuard}
      started={started}
    />
  );
}

/** Up next's bar: back into the story and one way on. */
export function NextStopActionBar({
  alternative,
  kind,
  limit,
  skip,
  start,
  started,
  state,
  story,
  waits,
  written,
}: {
  alternative: NextStopAlternative | null;
  kind: LearnKind;
  limit: LessonLimit | null;
  skip?: () => Promise<void>;
  start: ReturnType<typeof useNextStopStart>;
  started: boolean;
  state: "failed" | "ready" | "waiting";
  story: StoryEnd | null;
  /** The stop is being written, rather than held or refused. */
  waits: boolean;
  written: boolean;
}) {
  const skips = state === "failed" && skip && !limit;

  const offersLessons = usePlaysReadyLessons() && waits;
  // A disabled Start takes no press, so only another button in its place can have one on its way.
  const offersMeanwhile = state === "waiting" && (offersLessons || alternative !== null);
  const pressGuard = usePressGuard(String(offersMeanwhile), { arrives: true });
  const hasNote = start.failed || start.wait !== "none";

  return (
    <TaskActionBar note={hasNote && <BarNote startFailed={start.failed} wait={start.wait} />}>
      <QuestionActions
        back={story?.back && <QuestionBack onClick={story.back} />}
        secondary={
          limit ? (
            <LimitLogInLink limit={limit} />
          ) : (
            skips && <SkipAction disabled={start.busy} skip={skip} {...pressGuard} />
          )
        }
      >
        <MainPlace
          alternative={alternative}
          focus={written}
          kind={kind}
          limit={limit}
          offersLessons={offersLessons}
          pressGuard={pressGuard}
          start={start}
          started={started}
          state={state}
        />
      </QuestionActions>
    </TaskActionBar>
  );
}
