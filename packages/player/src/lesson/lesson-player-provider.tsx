"use client";

import { type TrackEvent } from "@zoonk/core/analytics/events";
import { type LessonPlace } from "@zoonk/core/lesson-player/lesson-place-contract";
import { type ChallengeTeam } from "@zoonk/core/library/challenges/challenge-team";
import { type PlayerLessonOrder } from "@zoonk/core/profile/lens/lens-contract";
import { usePreloadBaseMaps } from "@zoonk/learn/maps/base-map-store";
import { usePreloadMath } from "@zoonk/learn/rich-text/use-preload-math";
import { type ScriptChoice } from "@zoonk/utils/reading-script";
import { useEffectEvent, useLayoutEffect, useMemo, useReducer, useState } from "react";
import { type PlayerLinkComponent } from "../player-context";
import { LessonPicturesProvider } from "./_components/lesson-pictures";
import { showAttemptInView } from "./_utils/lesson-attempts";
import { addHeldAnswers } from "./_utils/lesson-resume";
import { createStartingState } from "./_utils/starting-state";
import {
  LessonPlayerConfigContext,
  LessonPlayerRuntimeContext,
  type LessonPlayerSlots,
} from "./lesson-player-context";
import { lessonPlayerReducer } from "./lesson-player-reducer";
import { getLessonScreen } from "./lesson-player-screen";
import { type LessonPlayerAction } from "./lesson-player-state";
import {
  type LessonPlayerAdapters,
  type LessonPlayerAnswer,
  type LessonPlayerLessonInput,
  type LessonPlayerRoutes,
  type LessonRunAnswers,
} from "./lesson-player-types";
import { AppliedFiguresProvider } from "./steps/applied-figures";
import { situationContextsFor, useSituationHost } from "./steps/simulation/situation-host";
import { LessonTutor } from "./tutor/lesson-tutor";
import { type LessonTutorConfig } from "./tutor/lesson-tutor-context";
import { useAbandonTracking } from "./use-abandon-tracking";
import { useExampleLines } from "./use-example-lines";
import { useFirstSceneClock } from "./use-first-scene-clock";
import { useLessonPlayerActions } from "./use-lesson-player-actions";
import { useLessonSounds } from "./use-lesson-sounds";
import { usePageLifecycle } from "./use-page-lifecycle";
import { usePreloadActivityCanvases } from "./use-preload-activity-canvases";
import { CANT_WRITE_TODAY, isChosenToday } from "./use-today-choice";

export type LessonPlayerProviderProps = {
  adapters: LessonPlayerAdapters;
  challengeTeam?: ChallengeTeam | null;
  children: React.ReactNode;
  /** Only a hook reveals `firstAnswer` immediately; graded screens still require Check. */
  firstAnswer?: LessonPlayerAnswer | string | null;
  goalId?: string | null;
  lesson: LessonPlayerLessonInput;
  linkComponent: PlayerLinkComponent;
  /** Screens the learner's progress needs no answer to, such as a turn they moved past unchecked. */
  optionalStepIds?: readonly string[];
  order?: LessonPlayerOrder;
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

type LessonPlayerOrder = Pick<PlayerLessonOrder, "noticeOwed" | "value">;

/**
 * The host passes the lesson again in the script the learner switched to; the screens follow it in
 * place, so the learner stays where they are.
 */
function useRewrittenScript({
  dispatch,
  lesson,
}: {
  dispatch: React.Dispatch<LessonPlayerAction>;
  lesson: LessonPlayerLessonInput;
}) {
  const readingScript = lesson.readingScript ?? null;
  const [shownScript, setShownScript] = useState(readingScript);

  if (shownScript !== readingScript) {
    setShownScript(readingScript);
    dispatch({ steps: lesson.steps, type: "stepsRewritten" });
  }

  return readingScript;
}

const NO_SLOTS: LessonPlayerSlots = {};
const NO_ANSWERS: LessonRunAnswers = [];
const NO_STEP_IDS: readonly string[] = [];
const NO_SCRIPT_CHOICES: ScriptChoice[] = [];

export function LessonPlayerProvider({
  adapters,
  challengeTeam = null,
  children,
  firstAnswer = null,
  goalId = null,
  lesson,
  linkComponent,
  optionalStepIds = NO_STEP_IDS,
  order,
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
  const situationContexts = situationContextsFor(useSituationHost(), lesson);

  const [state, dispatch] = useReducer(
    lessonPlayerReducer,
    { firstAnswer, lesson, optionalStepIds, order, place, resume, situationContexts },
    createStartingState,
  );

  const readingScript = useRewrittenScript({ dispatch, lesson });

  const exampleLines = useExampleLines({ adapters, steps: lesson.steps });
  useFirstSceneClock({ goalId, lessonId: lesson.id, state, track });

  const { actions, reopen, replayPlaces } = useLessonPlayerActions({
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

  const onOpen = useEffectEvent(() => {
    if (isChosenToday(CANT_WRITE_TODAY)) {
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

  const { savingSounds, setSoundsEnabled, sounds } = useLessonSounds({
    saveSounds: adapters.saveSounds,
    soundsEnabled,
  });

  const config = useMemo(
    () => ({
      adapters,
      buddy: tutor?.buddy,
      challengeTeam,
      exampleLines: exampleLines.lines,
      lesson: {
        id: lesson.id,
        language: lesson.language,
        readingScript,
        scriptChoices: lesson.scriptChoices ?? NO_SCRIPT_CHOICES,
        summary: lesson.summary,
        targetLanguage: lesson.targetLanguage,
        title: lesson.title,
      },
      linkComponent,
      outline,
      routes,
      saved,
      savingSounds,
      setSoundsEnabled,
      slots,
      soundsEnabled: sounds,
      track,
    }),
    [
      adapters,
      tutor?.buddy,
      challengeTeam,
      exampleLines.lines,
      lesson,
      linkComponent,
      outline,
      readingScript,
      saved,
      routes,
      savingSounds,
      setSoundsEnabled,
      slots,
      sounds,
      track,
    ],
  );

  const runtime = useMemo(
    () => ({ actions, played: state, screen, state: shown }),
    [actions, screen, shown, state],
  );

  return (
    <LessonPlayerConfigContext value={config}>
      <LessonPlayerRuntimeContext value={runtime}>
        <AppliedFiguresProvider initial={adapters.presentation?.view.applied}>
          <LessonTutor tutor={tutor}>
            <LessonPicturesProvider
              getLessonPictures={adapters.getLessonPictures}
              onPicturesLost={actions.skipSteps}
              steps={pictureSteps}
            >
              {children}
            </LessonPicturesProvider>
          </LessonTutor>
        </AppliedFiguresProvider>
      </LessonPlayerRuntimeContext>
    </LessonPlayerConfigContext>
  );
}
