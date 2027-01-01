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
import { type PlayerLinkComponent } from "../player-context";
import { showAttemptInView } from "./_utils/lesson-attempts";
import { addHeldAnswers } from "./_utils/lesson-resume";
import { createStartingState } from "./_utils/starting-state";
import {
  type CompanyScreens,
  LessonPlayerConfigContext,
  LessonPlayerRuntimeContext,
  type LessonPlayerSlots,
} from "./lesson-player-context";
import { lessonPlayerReducer } from "./lesson-player-reducer";
import { getLessonScreen } from "./lesson-player-screen";
import { LessonPlayerServices } from "./lesson-player-services";
import {
  type LessonPlayerAdapters,
  type LessonPlayerAnswer,
  type LessonPlayerLessonInput,
  type LessonPlayerRoutes,
  type LessonRunAnswers,
  type LessonViewer,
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

export type LessonPlayerProviderProps = {
  adapters: LessonPlayerAdapters;
  children: React.ReactNode;
  /** Only a hook reveals `firstAnswer` immediately; graded screens still require Check. */
  firstAnswer?: LessonPlayerAnswer | string | null;
  goalId?: string | null;
  companyScreens?: CompanyScreens | null;
  leftHanded?: boolean;
  lesson: LessonPlayerLessonInput;
  linkComponent: PlayerLinkComponent;
  /** Screens of earlier lessons that bring the learner's due words back before this one's first. */
  openers?: readonly PlayableLibraryStep[];
  /** Screens the learner's progress needs no answer to, such as a turn they moved past unchecked. */
  optionalStepIds?: readonly string[];
  outline?: boolean;
  place?: LessonPlace;
  resume?: LessonRunAnswers;
  saved?: boolean;
  routes: LessonPlayerRoutes;
  showsStreak?: boolean;
  slots?: LessonPlayerSlots;
  soundsEnabled?: boolean;
  track?: TrackEvent;
  tutor?: LessonTutorConfig;
  takeNavigationStart?: () => boolean;
  viewer: LessonViewer;
};

function noTracking() {
  return null;
}

const NO_SLOTS: LessonPlayerSlots = {};
const NO_ANSWERS: LessonRunAnswers = [];
const NO_STEP_IDS: readonly string[] = [];
const NO_OPENERS: readonly PlayableLibraryStep[] = [];
const NO_SCRIPT_CHOICES: ScriptChoice[] = [];

export function LessonPlayerProvider({
  adapters,
  children,
  firstAnswer = null,
  goalId = null,
  companyScreens = null,
  leftHanded,
  lesson,
  linkComponent,
  openers = NO_OPENERS,
  optionalStepIds = NO_STEP_IDS,
  outline = false,
  place,
  resume = NO_ANSWERS,
  saved = false,
  routes,
  showsStreak,
  slots = NO_SLOTS,
  soundsEnabled = false,
  takeNavigationStart,
  track = noTracking,
  tutor,
  viewer,
}: LessonPlayerProviderProps) {
  const [state, dispatch] = useReducer(
    lessonPlayerReducer,
    { firstAnswer, lesson, openers, optionalStepIds, place, resume },
    createStartingState,
  );

  const played = useMemo(
    () => ({ ...lesson, steps: [...openers, ...lesson.steps] }),
    [lesson, openers],
  );

  const readingScript = lesson.readingScript ?? null;
  const [shownScript, setShownScript] = useState(readingScript);

  // The host passes the lesson again in the script the learner switched to; the screens follow it
  // in place, so the learner stays where they are.
  if (shownScript !== readingScript) {
    setShownScript(readingScript);
    dispatch({ steps: played.steps, type: "stepsRewritten" });
  }

  const exampleLines = useExampleLines({ adapters, steps: lesson.steps });
  useFirstSceneClock({ goalId, lessonId: lesson.id, state, track });

  const { actions, reopen, replayPlaces, restoreUngraded, submitRetry } = useLessonPlayerActions({
    adapters,
    dispatch,
    isPageLesson: companyScreens !== null,
    lesson: played,
    state,
    track,
    viewer,
    writeExampleLines: exampleLines.write,
  });

  useAbandonTracking({ state, track });
  usePreloadMath(lesson.steps);
  usePreloadActivityCanvases(lesson.steps);
  usePreloadBaseMaps(lesson.steps);
  const shown = useMemo(() => showAttemptInView(state), [state]);
  const startsAgain = slots.onReplay !== undefined;
  const screen = useMemo(() => getLessonScreen(shown, { startsAgain }), [shown, startsAgain]);

  const pictureSteps = useMemo(() => Object.values(state.steps), [state.steps]);

  /** Pending while the server takes the places it's owed, which a start waits for too. */
  function recoverPlaces(held?: LessonRunAnswers): Promise<void> | undefined {
    const posted = replayPlaces();

    if (state.run.status !== "idle") {
      return;
    }

    if (!posted) {
      restoreUngraded();
      return;
    }

    const answers = addHeldAnswers(resume, held ?? reopen());

    return posted.then((recovered) => {
      if (recovered.length > 0) {
        dispatch({ answers, recovered, type: "unsentPlaced" });
      }

      restoreUngraded();
    });
  }

  usePageLifecycle({ onBack: () => void recoverPlaces() });

  const kept = use(KeptChoicesContext);

  const onOpen = useEffectEvent(() => {
    if (isChosenToday(CANT_WRITE_TODAY, kept)) {
      dispatch({ opening: true, type: "skipWriting" });
    }

    const held = state.run.status === "idle" ? reopen() : [];

    if (held.length > 0 && !(firstAnswer && !place && state.phase === "feedback")) {
      dispatch({ answers: addHeldAnswers(resume, held), type: "unsentPlaced" });
    }

    if (takeNavigationStart?.() && viewer.learnerId) {
      void startAfter(recoverPlaces(held), actions.retryStart);
    } else if (state.run.status === "idle") {
      void recoverPlaces(held);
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

  const config = {
    adapters,
    buddy: tutor?.buddy,
    companyScreens,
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
    showsStreak,
    slots,
    soundsEnabled: sounds.isOn,
    track,
  };

  const runtime = { actions, played: state, screen, state: shown };

  const presented = usePracticeReplay({
    dispatch,
    language: lesson.language,
    runtime,
    submitRetry,
  });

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

async function startAfter(recovering: Promise<void> | undefined, start: () => void) {
  if (recovering) {
    await recovering;
  }

  start();
}

function lessonDetails(lesson: LessonPlayerProviderProps["lesson"]) {
  return {
    drawing: lesson.drawing,
    icons: lesson.icons,
    id: lesson.id,
    language: lesson.language,
    readingScript: lesson.readingScript ?? null,
    scriptChoices: lesson.scriptChoices ?? NO_SCRIPT_CHOICES,
    summary: lesson.summary,
    targetLanguage: lesson.targetLanguage,
    title: lesson.title,
  };
}
