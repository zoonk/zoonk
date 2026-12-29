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
import { useSlowWait } from "../_utils/use-slow-wait";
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
  started,
}: {
  busy: boolean;
  disabled: boolean;
  failed: boolean;
  focus: boolean;
  kind: LearnKind;
  onStart: () => void;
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
 * What the bar's main place holds: the cap's way on, Start, or the wait's own step. A wait with no
 * step keeps Start in its place, disabled, so the screen holds still as the stop gets ready.
 */
function MainPlace({
  alternative,
  focus,
  kind,
  limit,
  start,
  started,
  state,
}: {
  alternative: NextStopAlternative | null;
  focus: boolean;
  kind: LearnKind;
  limit: LessonLimit | null;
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
    <StartButton
      busy={start.busy}
      disabled={start.moving || state === "waiting"}
      failed={state === "failed"}
      focus={focus}
      kind={kind}
      onStart={start.run}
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
  written: boolean;
}) {
  const skips = state === "failed" && skip && !limit;

  const hasNote = start.failed || start.wait !== "none";

  return (
    <TaskActionBar note={hasNote && <BarNote startFailed={start.failed} wait={start.wait} />}>
      <QuestionActions
        back={story?.back && <QuestionBack onClick={story.back} />}
        secondary={
          limit ? (
            <LimitLogInLink limit={limit} />
          ) : (
            skips && <SkipAction disabled={start.busy} skip={skip} />
          )
        }
      >
        <MainPlace
          alternative={alternative}
          focus={written}
          kind={kind}
          limit={limit}
          start={start}
          started={started}
          state={state}
        />
      </QuestionActions>
    </TaskActionBar>
  );
}
