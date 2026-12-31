"use client";

import { QuestionOptionProvider } from "@zoonk/learn/_components/question-option";
import { getTaskAsideRootProps } from "@zoonk/learn/_components/task-layout";
import { type SaveLesson, useLessonSaves } from "@zoonk/learn/saved-lessons/use-lesson-saves";
import { PendingMoment } from "@zoonk/learn/session/pending-moment";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { Activity, Suspense, lazy, useEffect, useRef, useState } from "react";
import { ActivityCanvasSkeleton } from "../activities/_components/activity-canvas";
import { playScreen } from "../activities/play/load-play-screen";
import { type PlayStep, getPlayStep } from "../activities/play/play-progress";
import { SpeakScreen } from "../activities/speak/speak-activity";
import { type ScreenTurn } from "../components/screen-turn";
import { isDrawnTry } from "./_utils/drawn-steps";
import { LESSON_CONTENT_ID } from "./_utils/lesson-focus";
import { isReadStep } from "./_utils/lesson-steps";
import { LessonAccessScreen } from "./access/lesson-access-screen";
import { LessonCompletionReady } from "./completion/lesson-completion-ready";
import { useCompletionProps } from "./completion/use-completion-props";
import { LessonActionBar } from "./lesson-action-bar";
import { BuddyAside, LessonAside } from "./lesson-aside";
import { LessonMapScreen } from "./lesson-map-screen";
import {
  LessonPlayerRuntimeContext,
  useLessonPlayer,
  useLessonPlayerConfig,
} from "./lesson-player-context";
import { LessonPlayerHeader } from "./lesson-player-header";
import { type PlayableLibraryStep } from "./lesson-player-types";
import { LessonPrompt } from "./lesson-prompt";
import { LessonSounds } from "./lesson-sounds";
import { LessonStage } from "./lesson-stage";
import { ScreenBarSlots } from "./screen-bar-slots";
import { getScreenRef, useKeptScreens } from "./use-kept-screens";
import { useLessonKeyboard } from "./use-lesson-keyboard";
import { useScreenTurn, useScreenTurns } from "./use-screen-turns";
import { useSkipUnanswerableSteps } from "./use-skip-unanswerable-steps";
import { useSwipeNavigation } from "./use-swipe-navigation";

const ReopenSketch = lazy(() =>
  import("../activities/sketch/reopen-sketch").then((module) => ({ default: module.ReopenSketch })),
);

const LessonCompletionMoment = lazy(() =>
  import("./completion/lesson-completion-moment").then((mod) => ({
    default: mod.LessonCompletionMoment,
  })),
);

function LessonCompletion() {
  const { slots, soundsEnabled } = useLessonPlayerConfig();
  const { actions, state } = useLessonPlayer();
  const props = useCompletionProps();

  if (state.completion?.status === "ready") {
    return <LessonCompletionReady onFinish={actions.retryCompletion} />;
  }

  if (!props) {
    return null;
  }

  const end = { ...props, soundsEnabled };

  if (slots.completion) {
    return slots.completion(end);
  }

  const story = <LessonCompletionMoment {...end} />;
  return slots.completionProviders ? slots.completionProviders(story, soundsEnabled) : story;
}

const cannotSave: SaveLesson = async () => null;

/** A saved lesson's end tells its story, which draws the header with the story's dots. */
function useStoryHeader(): boolean {
  const { slots } = useLessonPlayerConfig();
  const props = useCompletionProps();

  return Boolean(
    !slots.completionKeepsHeader && props?.completion.status === "saved" && props.completion.result,
  );
}

function PlayedLessonScreen(props: PlayStep) {
  const { PlayScreen } = playScreen.useRequiredModule();
  return <PlayScreen {...props} />;
}

function LessonContent() {
  const t = useExtracted();
  const { played, screen, state } = useLessonPlayer();
  const turn = useScreenTurn(state);
  const shown = screen.step && getScreenRef(state, screen.step.id);
  const kept = useKeptScreens(played, shown);
  const playing = getPlayStep(screen);

  if (state.run.status === "refused") {
    return <LessonAccessScreen refusal={state.run.refusal} />;
  }

  if (state.phase === "completed") {
    return (
      <Suspense fallback={<PendingMoment action={t("Continue")} />}>
        <LessonCompletion />
      </Suspense>
    );
  }

  if (screen.step?.kind === "activity" && screen.step.content.template === "speak") {
    return (
      <ScreenBarSlots key={screen.step.id}>
        <SpeakScreen stepId={screen.step.id} content={screen.step.content} />
      </ScreenBarSlots>
    );
  }

  if (playing) {
    return (
      <Suspense fallback={<ActivityCanvasSkeleton />}>
        <PlayedLessonScreen key={shown?.key} {...playing} />
      </Suspense>
    );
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
  const { isPageLesson, lesson } = useLessonPlayerConfig();
  const runtime = useLessonPlayer();
  const [left, setLeft] = useState(runtime);
  const [boardMisses, setBoardMisses] = useState<React.ReactNode>(null);

  if (isShown && left !== runtime) {
    setLeft(runtime);
  }

  return (
    <Activity mode={isShown ? "visible" : "hidden"}>
      <LessonPlayerRuntimeContext value={isShown ? runtime : left}>
        <LessonPrompt step={step}>
          <ScreenBarSlots>
            <div
              className="flex flex-1 flex-col"
              data-screen={screenKey}
              data-screen-hidden={isShown ? undefined : ""}
              // A company's lesson can be in another of its page's languages than the reader's.
              lang={isPageLesson ? lesson.language : undefined}
            >
              <LessonStage
                isShown={isShown}
                onBoardMisses={setBoardMisses}
                step={step}
                turn={turn}
              />
            </div>
            {isShown && <LessonActionBar boardMisses={boardMisses} />}
          </ScreenBarSlots>
        </LessonPrompt>
      </LessonPlayerRuntimeContext>
    </Activity>
  );
}

export function LessonPlayerShell() {
  const t = useExtracted();
  const { deferred } = useLessonPlayerConfig();
  const step = deferred?.step;

  if (
    deferred &&
    step?.kind === "activity" &&
    (step.content.template === "speak" || step.content.template === "sketch")
  ) {
    const aside = getTaskAsideRootProps();

    return (
      <QuestionOptionProvider>
        <div
          className={cn("bg-background flex h-dvh flex-col", aside.className)}
          data-aside={aside["data-aside"]}
          data-slot="lesson-player"
        >
          <LessonPlayerHeader saves={null} />
          {step.content.template === "sketch" ? (
            <Suspense fallback={<PendingMoment action={t("Open practice")} />}>
              <ReopenSketch
                step={step}
                content={step.content}
                runId={deferred.runId}
                dismiss={deferred.dismiss}
              />
            </Suspense>
          ) : (
            <main className="flex min-h-0 flex-1 flex-col overflow-y-auto">
              <ScreenBarSlots>
                <SpeakScreen
                  content={step.content}
                  stepId={step.id}
                  reopened={deferred.runId}
                  dismiss={deferred.dismiss}
                />
              </ScreenBarSlots>
            </main>
          )}
          <BuddyAside />
        </div>
      </QuestionOptionProvider>
    );
  }

  return (
    <QuestionOptionProvider>
      <LessonPlayerFrame />
    </QuestionOptionProvider>
  );
}

/**
 * Reading screens and the map sit on a teacher's dotted paper; questions keep a plain ground for
 * their answers. A language lesson's screens are plain too, except its summary, which looks the
 * same in every lesson.
 */
function useDotPaper(): boolean {
  const { isPageLesson, lesson } = useLessonPlayerConfig();
  const { screen, state } = useLessonPlayer();

  if (isPageLesson || state.run.status === "refused" || state.phase === "completed") {
    return false;
  }

  if (lesson.targetLanguage) {
    return state.phase !== "map" && screen.step?.kind === "summary";
  }

  return (
    state.phase === "map" ||
    Boolean(screen.step && isReadStep(screen.step) && !isDrawnTry(screen.step))
  );
}

function LessonPlayerFrame() {
  const t = useExtracted();
  const { adapters, isPageLesson, slots } = useLessonPlayerConfig();
  const { actions, screen, state } = useLessonPlayer();
  const dotPaper = useDotPaper();
  // The lesson's saves last as long as the lesson, past its end's own header, so a save that fails
  // after the bookmark is gone still says so.
  const lessonSaves = useLessonSaves(adapters.saveLesson ?? cannotSave);
  const saves = adapters.saveLesson ? lessonSaves : null;
  const storyHeader = useStoryHeader();
  const mainRef = useRef<HTMLElement>(null);
  const hostDrawsEnd = state.phase === "completed" && Boolean(slots.completion);

  // Both hands are on the instrument, so nothing sits beside the set.
  const isPlaying = getPlayStep(screen) !== null && screen.practice?.view === "exercise";

  const asideRoot =
    isPageLesson || state.run.status === "refused" || hostDrawsEnd || isPlaying
      ? undefined
      : getTaskAsideRootProps();

  const turns = useScreenTurns();

  useEffect(() => {
    if (!slots.completion && state.run.status === "started") {
      void import("./completion/lesson-completion-moment").catch(() => null);
    }
  }, [slots.completion, state.run.status]);

  useLessonKeyboard();
  useSkipUnanswerableSteps();
  useSwipeNavigation({ onBack: turns.back, onForward: turns.forward, ref: mainRef });

  return (
    <div
      className={cn(
        "ph-no-rageclick bg-background keyboard-fills:h-auto keyboard-fills:min-h-dvh flex h-dvh flex-col overflow-clip",
        "with-aside:data-keyboard:fixed with-aside:data-keyboard:inset-x-0 with-aside:data-keyboard:top-(--task-top) with-aside:data-keyboard:bottom-(--task-bottom) with-aside:data-keyboard:h-auto",
        asideRoot?.className,
      )}
      data-aside={asideRoot?.["data-aside"]}
      data-phase={state.phase}
      data-slot="lesson-player"
    >
      {!storyHeader && <LessonPlayerHeader saves={saves} />}
      <LessonSounds />

      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- The lesson observes input after its controls handle it. */}
      <main
        aria-label={t("Lesson content")}
        className={cn(
          "keyboard-fills:overflow-visible relative flex min-h-0 flex-1 scrollbar-gutter-stable flex-col overflow-x-hidden overflow-y-auto outline-none",
          dotPaper && "dot-paper",
        )}
        data-slot="task-frame-body"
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
          <LessonContent />
        </div>
      </main>

      {asideRoot && <LessonAside />}
    </div>
  );
}
