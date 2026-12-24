"use client";
import { type TrackEvent } from "@zoonk/core/analytics/events";
import { type LessonPlace } from "@zoonk/core/lesson-player/lesson-place-contract";
import { usePreloadBaseMaps } from "@zoonk/learn/maps/base-map-store";
import { usePreloadMath } from "@zoonk/learn/rich-text/use-preload-math";
import { type Recording } from "@zoonk/learn/speech/use-voice-recorder";
import { type ScriptChoice } from "@zoonk/utils/reading-script";
import { use, useEffectEvent, useLayoutEffect, useMemo, useReducer, useState } from "react";
import { useSavedSwitch } from "../_utils/use-saved-switch";
import { useDeferredPractice } from "../activities/speak/use-practice";
import { useStoryAgain } from "../guide/use-story-again";
import { type PlayerLinkComponent } from "../player-context";
import { showAttemptInView } from "./_utils/lesson-attempts";
import { skipSteps } from "./_utils/lesson-flow";
import { revealGuess } from "./_utils/lesson-results";
import { addHeldAnswers, resumeLesson } from "./_utils/lesson-resume";
import {
  LessonPlayerConfigContext,
  LessonPlayerRuntimeContext,
  type LessonPlayerSlots,
} from "./lesson-player-context";
import { lessonPlayerReducer } from "./lesson-player-reducer";
import { getLessonScreen } from "./lesson-player-screen";
import { LessonPlayerServices } from "./lesson-player-services";
import { type LessonPlayerState, createInitialState } from "./lesson-player-state";
import {
  type LessonPlayerAdapters,
  type LessonPlayerAnswer,
  type LessonPlayerLessonInput,
  type LessonPlayerRoutes,
  type LessonRunAnswers,
  type PlayableLibraryLesson,
  type PlayableLibraryStep,
} from "./lesson-player-types";
import { type LessonTutorConfig } from "./tutor/lesson-tutor-context";
import { useAbandonTracking } from "./use-abandon-tracking";
import { useExampleLines } from "./use-example-lines";
import { useFirstSceneClock } from "./use-first-scene-clock";
import { useLessonPlayerActions } from "./use-lesson-player-actions";
import { usePageLifecycle } from "./use-page-lifecycle";
import { usePracticeReplay } from "./use-practice-replay";
import { usePreloadActivityCanvases } from "./use-preload-activity-canvases";
import { CANT_WRITE_TODAY, KeptChoicesContext, isChosenToday } from "./use-today-choice";

function getOptionIds(step: PlayableLibraryStep): string[] {
  if (step.kind === "check") {
    return step.content.options.map((option) => option.id);
  }

  if (step.kind === "hook" && step.content.variant === "guess") {
    return step.content.options.map((option) => option.id);
  }

  return [];
}

function toFirstAnswer({
  first,
  firstAnswer,
}: {
  first: PlayableLibraryStep;
  firstAnswer: LessonPlayerAnswer | string;
}): LessonPlayerAnswer | null {
  if (typeof firstAnswer !== "string") {
    return firstAnswer;
  }

  if (!getOptionIds(first).includes(firstAnswer)) {
    return null;
  }

  return first.kind === "hook"
    ? { kind: "hook", optionId: firstAnswer }
    : { kind: "check", optionId: firstAnswer };
}

function createStartingState({
  firstAnswer,
  lesson,
  optionalStepIds,
  place,
  resume,
}: {
  firstAnswer: LessonPlayerAnswer | string | null;
  lesson: PlayableLibraryLesson;
  optionalStepIds: readonly string[];
  place?: LessonPlace;
  resume: LessonRunAnswers;
}): LessonPlayerState {
  const first = lesson.steps[0];
  const answer = first && firstAnswer ? toFirstAnswer({ first, firstAnswer }) : null;

  const state = skipSteps(
    createInitialState({ ...lesson, hasMap: lesson.summary !== null }),
    optionalStepIds,
  );

  if (!first || !answer || place) {
    return resumeLesson(state, resume, place);
  }

  if (resume.some(({ stepId }) => stepId in state.steps)) {
    return resumeLesson(state, resume);
  }

  const answering =
    first.kind === "activity" && first.content.practice
      ? lessonPlayerReducer(state, { type: "practiceStarted" })
      : state;

  const selected = lessonPlayerReducer(answering, {
    answer,
    stepId: first.id,
    type: "selectAnswer",
  });

  const result =
    answer.kind === "hook" ? revealGuess({ optionId: answer.optionId, step: first }) : null;

  return result
    ? lessonPlayerReducer(selected, {
        counts: false,
        result,
        stepId: first.id,
        type: "checkResolved",
      })
    : selected;
}

export type LessonPlayerProviderProps = {
  adapters: LessonPlayerAdapters;
  children: React.ReactNode;
  /** Only a hook reveals `firstAnswer` immediately; graded screens still require Check. */
  firstAnswer?: LessonPlayerAnswer | string | null;
  goalId?: string | null;
  leftHanded?: boolean;
  lesson: LessonPlayerLessonInput;
  linkComponent: PlayerLinkComponent;
  /** Screens the learner's progress needs no answer to, such as a turn they moved past unchecked. */
  optionalStepIds?: readonly string[];
  outline?: boolean;
  place?: LessonPlace;
  resume?: LessonRunAnswers;
  saved?: boolean;
  routes: LessonPlayerRoutes;
  slots?: LessonPlayerSlots;
  soundsEnabled?: boolean;
  track?: TrackEvent;
  tutor?: LessonTutorConfig;
  takeNavigationStart?: () => boolean;
  viewer: { guestRuns?: { guestId: string; runId: string }[]; learnerId: string | null };
};

function noTracking() {
  return null;
}

const NO_SLOTS: LessonPlayerSlots = {};
const NO_ANSWERS: LessonRunAnswers = [];
const NO_STEP_IDS: readonly string[] = [];
const NO_SCRIPT_CHOICES: ScriptChoice[] = [];

export function LessonPlayerProvider({
  adapters,
  children,
  firstAnswer = null,
  goalId = null,
  leftHanded,
  lesson,
  linkComponent,
  optionalStepIds = NO_STEP_IDS,
  outline = false,
  place,
  resume = NO_ANSWERS,
  saved = false,
  routes,
  slots = NO_SLOTS,
  soundsEnabled = false,
  takeNavigationStart,
  track = noTracking,
  tutor,
  viewer,
}: LessonPlayerProviderProps) {
  const [state, dispatch] = useReducer(
    lessonPlayerReducer,
    { firstAnswer, lesson, optionalStepIds, place, resume },
    createStartingState,
  );

  const readingScript = lesson.readingScript ?? null;
  const [shownScript, setShownScript] = useState(readingScript);

  // The host passes the lesson again in the script the learner switched to; the screens follow it
  // in place, so the learner stays where they are.
  if (shownScript !== readingScript) {
    setShownScript(readingScript);
    dispatch({ steps: lesson.steps, type: "stepsRewritten" });
  }

  const exampleLines = useExampleLines({ adapters, steps: lesson.steps });
  useFirstSceneClock({ goalId, lessonId: lesson.id, state, track });

  const { actions, reopen, replayPlaces, submitRetry } = useLessonPlayerActions({
    adapters,
    dispatch,
    learnerId: viewer.learnerId,
    lesson,
    state,
    track,
    writeExampleLines: exampleLines.write,
  });

  useAbandonTracking({ state, track });
  usePreloadMath(lesson.steps);
  usePreloadActivityCanvases(lesson.steps);
  usePreloadBaseMaps(lesson.steps);
  const shown = useMemo(() => showAttemptInView(state), [state]);
  const screen = useMemo(() => getLessonScreen(shown), [shown]);

  const pictureSteps = useMemo(() => Object.values(state.steps), [state.steps]);

  function recoverPlaces(held?: LessonRunAnswers) {
    const posted = replayPlaces();

    if (!posted || !viewer.learnerId || state.run.status !== "idle") {
      return;
    }

    const answers = addHeldAnswers(resume, held ?? reopen(viewer.learnerId, viewer.guestRuns));

    void posted.then((recovered) => {
      if (recovered.length > 0) {
        dispatch({ answers, recovered, type: "unsentPlaced" });
      }
    });
  }

  usePageLifecycle({ onBack: recoverPlaces });

  const kept = use(KeptChoicesContext);

  const onOpen = useEffectEvent(() => {
    if (isChosenToday(CANT_WRITE_TODAY, kept)) {
      dispatch({ opening: true, type: "skipWriting" });
    }

    const held =
      viewer.learnerId && state.run.status === "idle"
        ? reopen(viewer.learnerId, viewer.guestRuns)
        : [];

    if (held.length > 0 && !(firstAnswer && !place && state.phase === "feedback")) {
      dispatch({ answers: addHeldAnswers(resume, held), type: "unsentPlaced" });
    }

    if (takeNavigationStart?.() && viewer.learnerId) {
      actions.retryStart();
    } else if (viewer.learnerId && state.run.status === "idle") {
      recoverPlaces(held);
    }
  });

  // Before the first paint and before React replays a tap made while the page loaded, so the tap
  // can't act on the screen the server drew. Rendering can't read storage: the server has none.
  useLayoutEffect(() => {
    onOpen();
  }, []);

  const sounds = useSavedSwitch({ initial: soundsEnabled, save: adapters.saveSounds });

  const practiceTakes = useMemo(() => new Map<string, Recording & { id: string }>(), []);

  const deferred = useDeferredPractice(lesson);

  const config = useMemo(
    () => ({
      adapters,
      buddy: tutor?.buddy,
      deferred,
      exampleLines: exampleLines.lines,
      lesson: lessonDetails(lesson),
      linkComponent,
      outline,
      practiceTakes,
      routes,
      saved,
      savingSounds: sounds.isSaving,
      setSoundsEnabled: sounds.change,
      slots,
      soundsEnabled: sounds.isOn,
      track,
    }),
    [
      adapters,
      tutor?.buddy,
      deferred,
      exampleLines.lines,
      lesson,
      linkComponent,
      outline,
      practiceTakes,
      saved,
      routes,
      slots,
      sounds.change,
      sounds.isOn,
      sounds.isSaving,
      track,
    ],
  );

  const runtime = useMemo(
    () => ({ actions, played: state, screen, state: shown }),
    [actions, screen, shown, state],
  );

  const presented = usePracticeReplay({ dispatch, runtime: useStoryAgain(runtime), submitRetry });

  return (
    <LessonPlayerConfigContext value={config}>
      <LessonPlayerRuntimeContext value={presented}>
        <LessonPlayerServices
          lesson={lesson}
          adapters={adapters}
          leftHanded={leftHanded}
          stepId={screen.step?.id}
          onPicturesLost={actions.skipSteps}
          steps={pictureSteps}
          tutor={tutor}
        >
          {children}
        </LessonPlayerServices>
      </LessonPlayerRuntimeContext>
    </LessonPlayerConfigContext>
  );
}

function lessonDetails(lesson: LessonPlayerProviderProps["lesson"]) {
  return {
    id: lesson.id,
    language: lesson.language,
    readingScript: lesson.readingScript ?? null,
    scriptChoices: lesson.scriptChoices ?? NO_SCRIPT_CHOICES,
    summary: lesson.summary,
    targetLanguage: lesson.targetLanguage,
    title: lesson.title,
  };
}
