"use client";

import { setSoundsEnabledAction } from "@/app/[lang]/(app)/(settings)/settings/appearance/actions";
import { setLessonOrderAction } from "@/app/[lang]/(app)/(settings)/settings/how-you-learn/actions";
import { LESSON_FEEDBACK_SLOTS } from "@/components/feedback/lesson-feedback-slots";
import { LearningLink } from "@/components/learn/learning-link";
import { type TutorViewer } from "@/components/learn/main-ask-tutor";
import { MainLearnProvider } from "@/components/learn/main-learn-provider";
import { useSignUpHref } from "@/components/learn/use-sign-up-href";
import { useLessonStorySlots } from "@/components/session/use-lesson-session-slots";
import { redirect, useRouter } from "@/i18n/navigation";
import { requestCodeRun } from "@/lib/code-runs/code-run-request";
import { postToApp } from "@/lib/http/post-to-app";
import { setReadingScriptAction } from "@/lib/language/reading-script-action";
import { useTutorConfig } from "@/lib/learn/tutor-config";
import { useTutorCards } from "@/lib/learn/use-tutor-cards";
import { sendLessonClock } from "@/lib/lessons/lesson-clock-request";
import {
  getExampleLine,
  requestAnswerExplanation,
  requestExampleLine,
} from "@/lib/lessons/lesson-help-requests";
import { STUDY_SESSION_PARAM } from "@/lib/lessons/lesson-player-params";
import { checkLessonStep } from "@/lib/lessons/lesson-step-check";
import { takeStudyNavigation } from "@/lib/lessons/wait-for-user-activation";
import { getLevelCheckHref } from "@/lib/placement-test/level-check-href";
import { saveLessonIn } from "@/lib/saved-lessons/save-lesson";
import { type LessonOpening } from "@/lib/session/lesson-opening";
import { SESSION_BLOCK_PARAM } from "@/lib/session/session-block-param";
import { type LessonSituations } from "@/lib/situations/load-lesson-situations";
import { situationAdaptersFor } from "@/lib/situations/situation-adapters";
import { requestSpokenGrade } from "@/lib/speech/spoken-answer-request";
import { SPOKEN_TAKE_REQUESTS } from "@/lib/speech/spoken-take-requests";
import { trackEvent } from "@zoonk/core/analytics/client";
import { type LessonPlaceOutcome } from "@zoonk/core/lesson-player/update-lesson-place";
import { type ChallengeTeam } from "@zoonk/core/library/challenges/challenge-team";
import { type PlayerLessonOrder } from "@zoonk/core/profile/lens/lens-contract";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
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
import { SituationHostProvider } from "@zoonk/player/lesson/steps/simulation/situation-host";
import { type LessonTutorWords } from "@zoonk/player/questions/tutor-suggestion-words";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useMemo } from "react";
import { completeLibraryLessonAction, getLessonPicturesAction } from "./lesson-player-actions";
import { startLibraryLesson } from "./start-library-lesson";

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
  orderGoalId,
  studySessionId,
  opening,
  onOpened,
  targetLanguage,
}: {
  /** The active goal: a lesson is saved from one, so without it the player has no bookmark. */
  goalId: string | null;
  /** The goal whose lesson order this lesson plays in; without it, a switch holds for this lesson. */
  orderGoalId: string | null;
  opening: LessonOpening;
  onOpened: () => void;
  learnerId: string | null;
  lessonId: string;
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
    requestExampleLine,
    runCode: requestCodeRun,
    ...(goalId && { saveLesson: saveLessonIn(goalId) }),
    ...(orderGoalId && {
      saveLessonOrder: (order) => setLessonOrderAction({ goalId: orderGoalId, order }),
    }),
    ...(learnerId && { saveSounds: setSoundsEnabledAction }),
    ...(learnerId &&
      targetLanguage && {
        setReadingScript: (script) => setReadingScriptAction(targetLanguage, script),
      }),
    spokenTakes: SPOKEN_TAKE_REQUESTS,
    startLesson: (input) =>
      startLibraryLesson({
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

const NO_SAVED_RUNS = {};
const NO_WORLDS: LessonSituations["worlds"] = [];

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
  /** The order the learner's goal plays lessons in; without it, Try it myself. */
  order?: PlayerLessonOrder | null;
  learnerId: string | null;
  lesson: LessonPlayerLessonInput;
  outline?: boolean;
  place?: LessonPlayerProviderProps["place"];
  resume?: LessonRunAnswers;
  saved?: boolean;
  routing?: LessonRouting;
  /** The learner's last runs and world, when the lesson has situation screens and a goal. */
  situations?: LessonSituations | null;
  finishedBlockId?: string | null;
  opening?: LessonOpening;
  soundsEnabled: boolean;
  studySessionId: string | null;
  tutor: TutorViewer;
  /** The learner's goal asks one narrow question and this lesson settles part of it. */
  tutorAsksWhy?: boolean;
  tutorWords?: LessonTutorWords;
};

function LessonPlayerVisit({
  goalId: lessonGoalId = null,
  challengeTeam = null,
  endingSlots,
  guestRuns,
  firstAnswer,
  learnerId,
  lesson,
  order = null,
  outline = false,
  place,
  resume,
  saved,
  routing = DEFAULT_ROUTING,
  situations = null,
  finishedBlockId = null,
  opening = null,
  soundsEnabled,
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
        onOpened: () => router.replace("/today"),
        opening,
        orderGoalId: order?.goalId ?? null,
        studySessionId,
        targetLanguage: lesson.targetLanguage,
      }),
    [
      learnerId,
      lesson.id,
      lesson.targetLanguage,
      lessonGoalId,
      opening,
      order?.goalId,
      router,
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
    () => ({ ...LESSON_FEEDBACK_SLOTS, ...storySlots, ...endingSlots }),
    [endingSlots, storySlots],
  );

  const signUp = useSignUpHref();

  const routes = useMemo(
    () => ({
      ...routing,
      checkLevel: getLevelCheckHref,
      mistakes: "/mistakes",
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

  const situationAdapters = useMemo(
    () => (situations ? situationAdaptersFor(situations.goalId) : null),
    [situations],
  );

  return (
    <SituationHostProvider
      adapters={situationAdapters}
      saved={situations?.saved ?? NO_SAVED_RUNS}
      worlds={situations?.worlds ?? NO_WORLDS}
    >
      <LessonPlayerProvider
        adapters={adapters}
        challengeTeam={challengeTeam}
        firstAnswer={firstAnswer}
        goalId={lessonGoalId}
        lesson={lesson}
        linkComponent={LearningLink}
        order={order ?? undefined}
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
        <LessonPlayerShell />
      </LessonPlayerProvider>
    </SituationHostProvider>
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
