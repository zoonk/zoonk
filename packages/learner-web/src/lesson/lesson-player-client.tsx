"use client";

import { trackEvent } from "@zoonk/core/analytics/client";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { MissionDoneProvider } from "@zoonk/learn/missions/mission-done-layer";
import { useLessonPlayerConfig } from "@zoonk/player/lesson/lesson-player-context";
import {
  LessonPlayerProvider,
  type LessonPlayerProviderProps,
} from "@zoonk/player/lesson/lesson-player-provider";
import { LessonPlayerShell } from "@zoonk/player/lesson/lesson-player-shell";
import {
  type LessonPlayerLessonInput,
  type LessonPlayerRoutes,
  type LessonRunAnswers,
} from "@zoonk/player/lesson/lesson-player-types";
import { type LessonTutorWords } from "@zoonk/player/questions/tutor-suggestion-words";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { useMemo } from "react";
import { LESSON_FEEDBACK_SLOTS } from "../components/feedback/lesson-feedback-slots";
import { type TutorViewer } from "../components/learn/learner-ask-tutor";
import { LearnerProvider } from "../components/learn/learner-provider";
import { useLearnerSite } from "../components/learn/learner-site";
import { LearningLink } from "../components/learn/learning-link";
import { useSignUpHref } from "../components/learn/use-sign-up-href";
import { useLessonStorySlots } from "../components/session/use-lesson-session-slots";
import { redirect, useRouter } from "../i18n/navigation";
import { getTailorHref } from "../lib/goals/goal-opens-href";
import { getGoalSetupHref } from "../lib/goals/goal-start-hrefs";
import { useTutorConfig } from "../lib/learn/tutor-config";
import { useTutorCards } from "../lib/learn/use-tutor-cards";
import { STUDY_SESSION_PARAM } from "../lib/lessons/lesson-player-params";
import { takeStudyNavigation } from "../lib/lessons/wait-for-user-activation";
import { getLevelCheckHref } from "../lib/placement-test/level-check-href";
import { type LessonOpening } from "../lib/session/lesson-opening";
import { SESSION_BLOCK_PARAM } from "../lib/session/session-block-param";
import { createAdapters } from "./lesson-player-adapters";
import { renderSeePlan } from "./see-plan-press";

export type LessonRouting = Pick<LessonPlayerRoutes, "exit" | "exitTo" | "nextLesson">;

const DEFAULT_ROUTING: LessonRouting = { exit: "/", exitTo: null, nextLesson: null };

type LessonPlayerClientProps = {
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
  leftHanded?: boolean;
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
  endingSlots,
  guestRuns,
  firstAnswer,
  learnerId,
  leftHanded,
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
  const { company } = useLearnerSite();
  const hasOwnExamples = !company;

  const reopenedBlockId = useFirstValue(finishedBlockId);

  const adapters = useMemo(
    () =>
      createAdapters({
        goalId: lessonGoalId,
        hasOwnExamples,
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
      hasOwnExamples,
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

  const { upgradeHref } = useLearnerSite();
  const signUp = useSignUpHref();

  const routes = useMemo(
    () => ({
      ...routing,
      checkLevel: getLevelCheckHref,
      mistakes: "/mistakes",
      personalize: getTailorHref,
      seePlan: (planGoalId: string) => `/start/${planGoalId}`,
      signUp,
      upgrade: upgradeHref,
    }),
    [routing, signUp, upgradeHref],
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
      firstAnswer={firstAnswer}
      goalId={lessonGoalId}
      leftHanded={leftHanded}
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
    <LearnerProvider>
      <LessonPlayerVisit key={bfcacheId} {...props} />
    </LearnerProvider>
  );
}
