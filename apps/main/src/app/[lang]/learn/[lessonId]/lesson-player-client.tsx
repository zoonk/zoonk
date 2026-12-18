"use client";

import { setSoundsEnabledAction } from "@/app/[lang]/(app)/(settings)/settings/appearance/actions";
import { LESSON_FEEDBACK_SLOTS } from "@/components/feedback/lesson-feedback-slots";
import { LearningLink } from "@/components/learn/learning-link";
import { type TutorViewer } from "@/components/learn/main-ask-tutor";
import { MainLearnProvider } from "@/components/learn/main-learn-provider";
import { useSignUpHref } from "@/components/learn/use-sign-up-href";
import { useLessonStorySlots } from "@/components/session/use-lesson-session-slots";
import { redirect, useRouter } from "@/i18n/navigation";
import { requestCodeRun } from "@/lib/code-runs/code-run-request";
import { getTailorHref } from "@/lib/goals/goal-opens-href";
import { postToApp } from "@/lib/http/post-to-app";
import { setReadingScriptAction } from "@/lib/language/reading-script-action";
import { useTutorConfig } from "@/lib/learn/tutor-config";
import { useTutorCards } from "@/lib/learn/use-tutor-cards";
import { sendLessonClock } from "@/lib/lessons/lesson-clock-request";
import {
  getExampleLine,
  requestActivityHint,
  requestAnswerExplanation,
  requestExampleLine,
} from "@/lib/lessons/lesson-help-requests";
import { STUDY_SESSION_PARAM } from "@/lib/lessons/lesson-player-params";
import { checkLessonStep } from "@/lib/lessons/lesson-step-check";
import { takeStudyNavigation } from "@/lib/lessons/wait-for-user-activation";
import { getLevelCheckHref } from "@/lib/placement-test/level-check-href";
import { getGoalSetupHref } from "@/lib/public/public-hrefs";
import { saveLessonIn } from "@/lib/saved-lessons/save-lesson";
import { type LessonOpening } from "@/lib/session/lesson-opening";
import { SESSION_BLOCK_PARAM } from "@/lib/session/session-block-param";
import { requestSpokenGrade } from "@/lib/speech/spoken-answer-request";
import { SPOKEN_TAKE_REQUESTS } from "@/lib/speech/spoken-take-requests";
import { trackEvent } from "@zoonk/core/analytics/client";
import { type LessonPlaceOutcome } from "@zoonk/core/lesson-player/update-lesson-place";
import { type ChallengeTeam } from "@zoonk/core/library/challenges/challenge-team";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { MissionDoneProvider } from "@zoonk/learn/missions/mission-done-layer";
import { useLessonPlayerConfig } from "@zoonk/player/lesson/lesson-player-context";
import {
  LessonPlayerProvider,
  type LessonPlayerProviderProps,
} from "@zoonk/player/lesson/lesson-player-provider";
import { LessonPlayerShell } from "@zoonk/player/lesson/lesson-player-shell";
import {
  type LessonPlayerAdapters,
  type LessonPlayerLessonInput,
  type LessonPlayerRoutes,
  type LessonRunAnswers,
} from "@zoonk/player/lesson/lesson-player-types";
import { type LessonTutorWords } from "@zoonk/player/questions/tutor-suggestion-words";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useMemo } from "react";
import { completeLibraryLessonAction, getLessonPicturesAction } from "./lesson-player-actions";
import { renderSeePlan } from "./see-plan-press";
import { type LessonStartDestination, startLibraryLesson } from "./start-library-lesson";

export type LessonRouting = Pick<LessonPlayerRoutes, "exit" | "exitTo" | "nextLesson">;

const DEFAULT_ROUTING: LessonRouting = { exit: "/", exitTo: null, nextLesson: null };

/**
 * The address opened a stop of the goal's path. Once it's started the address names its session, so a
 * reload goes on with the lesson, or reads its story back after it's finished, whatever set is open.
 */
function keepStudySession({
  opening,
  sessionId,
}: {
  opening: LessonOpening;
  sessionId: string | null;
}) {
  if (opening && sessionId) {
    history.replaceState(null, "", `${location.pathname}?${STUDY_SESSION_PARAM}=${sessionId}`);
  }
}

function createAdapters({
  goalId,
  learnerId,
  lessonId,
  startsForGoalId,
  studySessionId,
  opening,
  onOpened,
  targetLanguage,
}: {
  /** The active goal: a lesson is saved from one, so without it the player has no bookmark. */
  goalId: string | null;
  opening: LessonOpening;
  onOpened: (destination: LessonStartDestination) => void;
  learnerId: string | null;
  lessonId: string;
  startsForGoalId: string | null;
  studySessionId: string | null;
  targetLanguage: string | null;
}): LessonPlayerAdapters {
  const visit = { sessionId: studySessionId };

  return {
    checkStep: checkLessonStep,
    completeLesson: (input) =>
      completeLibraryLessonAction({
        ...input,
        lessonId,
        supportsTimelineDates: true,
        timeZone: getLocalTimeZone(),
      }),
    explainAnswer: requestAnswerExplanation,
    getExampleLine,
    getLessonPictures: (stepIds) => getLessonPicturesAction(lessonId, stepIds),
    gradeSpokenAnswer: (input) => requestSpokenGrade({ ...input, studySessionId: visit.sessionId }),
    hint: requestActivityHint,
    requestExampleLine,
    runCode: requestCodeRun,
    ...(goalId && { saveLesson: saveLessonIn(goalId) }),
    ...(learnerId && { saveSounds: setSoundsEnabledAction }),
    ...(learnerId &&
      targetLanguage && {
        setReadingScript: (script) => setReadingScriptAction(targetLanguage, script),
      }),
    spokenTakes: SPOKEN_TAKE_REQUESTS,
    startLesson: (input) =>
      startLibraryLesson({
        goalId: startsForGoalId,
        lessonId,
        onOpened,
        onSession: (id) => {
          visit.sessionId = id;
          keepStudySession({ opening, sessionId: id });
        },
        opening,
        renderedLearnerId: learnerId ?? undefined,
        runId: input?.runId,
        studySessionId: visit.sessionId,
      }),
    updateLessonClock: (input) => sendLessonClock({ input, lessonId }),
    updateLessonPlace: (body) =>
      postToApp<LessonPlaceOutcome>({
        body,
        keepalive: true,
        path: `/api/library/lessons/${encodeURIComponent(lessonId)}/place`,
      }),
  };
}

type LessonPlayerClientProps = {
  challengeTeam?: ChallengeTeam | null;
  endingSlots?: Pick<
    NonNullable<LessonPlayerProviderProps["slots"]>,
    | "completion"
    | "completionActions"
    | "completionDetails"
    | "completionKeepsHeader"
    | "completionTitled"
  >;
  firstAnswer: string | null;
  goalId?: string | null;
  guestRuns?: LessonPlayerProviderProps["viewer"]["guestRuns"];
  learnerId: string | null;
  lesson: LessonPlayerLessonInput;
  optionalStepIds?: LessonPlayerProviderProps["optionalStepIds"];
  outline?: boolean;
  place?: LessonPlayerProviderProps["place"];
  resume?: LessonRunAnswers;
  saved?: boolean;
  routing?: LessonRouting;
  finishedBlockId?: string | null;
  opening?: LessonOpening;
  soundsEnabled: boolean;
  startsForGoalId?: string | null;
  studySessionId: string | null;
  tutor: TutorViewer;
  /** The learner's goal asks one narrow question and this lesson settles part of it. */
  tutorAsksWhy?: boolean;
  tutorWords?: LessonTutorWords;
};

function LessonWithMissions() {
  const { buddy, soundsEnabled } = useLessonPlayerConfig();

  return (
    <MissionDoneProvider buddy={buddy ?? null} soundsEnabled={soundsEnabled}>
      <LessonPlayerShell />
    </MissionDoneProvider>
  );
}

function LessonPlayerVisit({
  goalId: lessonGoalId = null,
  challengeTeam = null,
  endingSlots,
  guestRuns,
  firstAnswer,
  learnerId,
  lesson,
  optionalStepIds,
  outline = false,
  place,
  resume,
  saved,
  routing = DEFAULT_ROUTING,
  finishedBlockId = null,
  opening = null,
  soundsEnabled,
  startsForGoalId = null,
  studySessionId,
  tutor: tutorViewer,
  tutorAsksWhy = false,
  tutorWords,
}: LessonPlayerClientProps) {
  const router = useRouter();
  const locale = useAppLocale();

  const reopenedBlockId = useFirstValue(finishedBlockId);

  const adapters = useMemo(
    () =>
      createAdapters({
        goalId: lessonGoalId,
        learnerId,
        lessonId: lesson.id,
        onOpened: (destination) => {
          const setupGoalId = startsForGoalId ?? lessonGoalId;

          router.replace(
            destination === "setup" && setupGoalId ? getGoalSetupHref(setupGoalId) : "/today",
          );
        },
        opening,
        startsForGoalId,
        studySessionId,
        targetLanguage: lesson.targetLanguage,
      }),
    [
      learnerId,
      lesson.id,
      lesson.targetLanguage,
      lessonGoalId,
      opening,
      router,
      startsForGoalId,
      studySessionId,
    ],
  );

  const { buddy, canAsk, goalId } = tutorViewer;
  const cards = useTutorCards(goalId, lesson.id);

  const tutor = useTutorConfig({
    asksWhy: tutorAsksWhy,
    buddy,
    canAsk,
    cards,
    lessonWords: tutorWords,
  });

  const storySlots = useLessonStorySlots({
    buddy,
    inSession: opening !== null || studySessionId !== null,
    lessonId: lesson.id,
  });

  const slots = useMemo(
    () => ({ ...LESSON_FEEDBACK_SLOTS, ...storySlots, ...endingSlots, seePlan: renderSeePlan }),
    [endingSlots, storySlots],
  );

  const signUp = useSignUpHref();

  const routes = useMemo(
    () => ({
      ...routing,
      checkLevel: getLevelCheckHref,
      mistakes: "/mistakes",
      personalize: getTailorHref,
      seePlan: (planGoalId: string) => `/start/${planGoalId}`,
      signUp,
      upgrade: "/subscription",
    }),
    [routing, signUp],
  );

  if (reopenedBlockId) {
    redirect({
      href: {
        pathname: "/session",
        query: {
          [SESSION_BLOCK_PARAM]: reopenedBlockId,
          ...(studySessionId && { [STUDY_SESSION_PARAM]: studySessionId }),
        },
      },
      locale,
    });
  }

  return (
    <LessonPlayerProvider
      adapters={adapters}
      challengeTeam={challengeTeam}
      firstAnswer={firstAnswer}
      goalId={lessonGoalId}
      lesson={lesson}
      linkComponent={LearningLink}
      optionalStepIds={optionalStepIds}
      outline={outline}
      place={place}
      resume={resume}
      saved={saved}
      routes={routes}
      slots={slots}
      soundsEnabled={soundsEnabled}
      takeNavigationStart={opening ? takeStudyNavigation : undefined}
      track={trackEvent}
      tutor={tutor}
      viewer={{ guestRuns, learnerId }}
    >
      <LessonWithMissions />
    </LessonPlayerProvider>
  );
}

/**
 * A link or redirect opens the lesson as the server has it now, so a finished lesson starts over;
 * Back and forward keep the screen as it was.
 */
export function LessonPlayerClient(props: LessonPlayerClientProps) {
  const { bfcacheId } = useRouter();

  return (
    <MainLearnProvider>
      <LessonPlayerVisit key={bfcacheId} {...props} />
    </MainLearnProvider>
  );
}
