"use client";

import { MainActionSlotProvider } from "@zoonk/learn/_components/main-action-slot";
import { OwnFeedbackReveal } from "@zoonk/learn/_components/reveal-when-shown";
import { getTaskAsideRootProps } from "@zoonk/learn/_components/task-layout";
import { type SaveLesson, useLessonSaves } from "@zoonk/learn/saved-lessons/use-lesson-saves";
import { getLessonCelebration } from "@zoonk/learn/session/lesson-celebration";
import { MomentAfterCeremony } from "@zoonk/learn/session/moment-ceremony";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { Activity, useRef, useState } from "react";
import { type ScreenTurn } from "../components/screen-turn";
import { PlayerAudioProvider } from "../player-audio-context";
import { getPlayerStepAudioUrl } from "../player-step";
import { LESSON_CONTENT_ID } from "./_utils/lesson-focus";
import { isLanguageStep, isReadStep } from "./_utils/lesson-steps";
import { LessonAccessScreen } from "./access/lesson-access-screen";
import { LessonCompletionMoment } from "./completion/lesson-completion-moment";
import { LessonCompletionReady } from "./completion/lesson-completion-ready";
import { useCompletionProps } from "./completion/use-completion-props";
import { LessonActionBar } from "./lesson-action-bar";
import { LessonAside } from "./lesson-aside";
import { LessonMapScreen } from "./lesson-map-screen";
import {
  LessonPlayerRuntimeContext,
  useLessonPlayer,
  useLessonPlayerConfig,
} from "./lesson-player-context";
import { LessonPlayerHeader } from "./lesson-player-header";
import { type PlayableLibraryStep } from "./lesson-player-types";
import { LessonScreenMenu } from "./lesson-screen-menu";
import { LessonSounds } from "./lesson-sounds";
import { LessonStage } from "./lesson-stage";
import { getScreenRef, useKeptScreens } from "./use-kept-screens";
import { useLessonKeyboard } from "./use-lesson-keyboard";
import { useRevealFeedback } from "./use-reveal-feedback";
import { useScreenTurn, useScreenTurns } from "./use-screen-turns";
import { useSkipUnanswerableSteps } from "./use-skip-unanswerable-steps";
import { useSwipeNavigation } from "./use-swipe-navigation";
import { useIsQuietListening } from "./use-today-choice";

function usePromptAudioUrl(step: PlayableLibraryStep): string | null {
  const isQuiet = useIsQuietListening(step.kind);
  return isLanguageStep(step) && !isQuiet ? getPlayerStepAudioUrl(step.exercise) : null;
}

function LessonCompletion() {
  const { slots } = useLessonPlayerConfig();
  const { actions, state } = useLessonPlayer();
  const props = useCompletionProps();

  if (state.completion?.status === "ready") {
    return <LessonCompletionReady onFinish={actions.retryCompletion} />;
  }

  if (!props) {
    return null;
  }

  return (
    <MomentAfterCeremony
      moments={props.completion.result ? getLessonCelebration(props.completion.result) : null}
      render={slots.ceremony}
    >
      {slots.completion ? slots.completion(props) : <LessonCompletionMoment {...props} />}
    </MomentAfterCeremony>
  );
}

const cannotSave: SaveLesson = async () => null;

/**
 * The lesson's saves last as long as the lesson, past a host's header over its end, so a save that
 * fails after the bookmark is gone still says so.
 */
function LessonHeader() {
  const { adapters, slots } = useLessonPlayerConfig();
  const props = useCompletionProps();
  const saves = useLessonSaves(adapters.saveLesson ?? cannotSave);

  const completionHeader = props
    ? slots.completionHeader?.({ ...props, menu: <LessonScreenMenu /> })
    : null;

  return completionHeader ?? <LessonPlayerHeader saves={adapters.saveLesson ? saves : null} />;
}

function LessonContent() {
  const { played, screen, state } = useLessonPlayer();
  const turn = useScreenTurn(state);
  const shown = screen.step && getScreenRef(state, screen.step.id);
  const kept = useKeptScreens(played, shown);

  if (state.run.status === "refused") {
    return <LessonAccessScreen refusal={state.run.refusal} />;
  }

  if (state.phase === "completed") {
    return <LessonCompletion />;
  }

  const screens = [...(shown ? [shown] : []), ...kept].map(({ key, stepId }) => {
    const step = state.steps[stepId];
    const isShown = key === shown?.key;

    return (
      step && (
        <LessonScreen
          isShown={isShown}
          key={key}
          screenKey={key}
          step={step}
          turn={isShown ? turn : null}
        />
      )
    );
  });

  return (
    <>
      {state.phase === "map" && <LessonMapScreen />}
      {screens}
    </>
  );
}

/**
 * A screen out of view reads the lesson as the learner left it, so it doesn't redraw on every
 * change while they work on another screen.
 */
function LessonScreen({
  isShown,
  screenKey,
  step,
  turn,
}: {
  isShown: boolean;
  screenKey: string;
  step: PlayableLibraryStep;
  turn: ScreenTurn | null;
}) {
  const runtime = useLessonPlayer();
  const [left, setLeft] = useState(runtime);
  const audioUrl = usePromptAudioUrl(step);

  if (isShown && left !== runtime) {
    setLeft(runtime);
  }

  return (
    <Activity mode={isShown ? "visible" : "hidden"}>
      <LessonPlayerRuntimeContext value={isShown ? runtime : left}>
        <PlayerAudioProvider audioUrl={audioUrl}>
          <MainActionSlotProvider>
            <div className="flex flex-1 flex-col" data-screen={screenKey}>
              <LessonStage isShown={isShown} step={step} turn={turn} />
            </div>
            {isShown && <LessonActionBar />}
          </MainActionSlotProvider>
        </PlayerAudioProvider>
      </LessonPlayerRuntimeContext>
    </Activity>
  );
}

export function LessonPlayerShell() {
  return <LessonPlayerFrame />;
}

/**
 * Reading screens and the map sit on a teacher's dotted paper; questions keep a plain ground for
 * their answers. A language lesson's screens are plain too, except its summary, which looks the
 * same in every lesson.
 */
function useDotPaper(): boolean {
  const { lesson } = useLessonPlayerConfig();
  const { screen, state } = useLessonPlayer();

  if (state.run.status === "refused" || state.phase === "completed") {
    return false;
  }

  if (lesson.targetLanguage) {
    return state.phase !== "map" && screen.step?.kind === "summary";
  }

  return state.phase === "map" || Boolean(screen.step && isReadStep(screen.step));
}

function LessonPlayerFrame() {
  const t = useExtracted();
  const { actions, state } = useLessonPlayer();
  const dotPaper = useDotPaper();
  const mainRef = useRef<HTMLElement>(null);
  const asideRoot = state.run.status === "refused" ? undefined : getTaskAsideRootProps();

  const turns = useScreenTurns();

  useLessonKeyboard();
  useSkipUnanswerableSteps();
  useRevealFeedback(mainRef);
  useSwipeNavigation({ onBack: turns.back, onForward: turns.forward, ref: mainRef });

  return (
    <div
      className={cn(
        "ph-no-rageclick bg-background flex h-dvh flex-col overflow-hidden",
        asideRoot?.className,
      )}
      data-aside={asideRoot?.["data-aside"]}
      data-phase={state.phase}
      data-slot="lesson-player"
    >
      <LessonHeader />
      <LessonSounds />

      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- The lesson observes input after its controls handle it. */}
      <main
        aria-label={t("Lesson content")}
        className={cn(
          "flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto outline-none",
          dotPaper && "dot-paper",
        )}
        id={LESSON_CONTENT_ID}
        // oxlint-disable-next-line zoonk/held-press-control -- Lesson controls replay their own early presses. The content landmark observes the resulting click.
        onClick={actions.engage}
        onKeyDown={(event) => {
          const lessonKey =
            event.key.length === 1 || event.key === "Enter" || event.key.startsWith("Arrow");

          if (lessonKey && !event.ctrlKey && !event.metaKey && !event.altKey) {
            actions.engage();
          }
        }}
        ref={mainRef}
        tabIndex={-1}
      >
        <div className="flex min-h-full flex-col">
          <OwnFeedbackReveal>
            <LessonContent />
          </OwnFeedbackReveal>
        </div>
      </main>

      {asideRoot && <LessonAside />}
    </div>
  );
}
