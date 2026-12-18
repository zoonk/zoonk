"use client";

import { LESSON_FEEDBACK_SLOTS } from "@/components/feedback/lesson-feedback-slots";
import { LearningLink } from "@/components/learn/learning-link";
import { type TutorViewer } from "@/components/learn/main-ask-tutor";
import { MainLearnProvider } from "@/components/learn/main-learn-provider";
import { useSignUpHref } from "@/components/learn/use-sign-up-href";
import { useLessonStorySlots } from "@/components/session/use-lesson-session-slots";
import { redirect, useRouter } from "@/i18n/navigation";
import { useTutorConfig } from "@/lib/learn/tutor-config";
import { useTutorCards } from "@/lib/learn/use-tutor-cards";
import { STUDY_SESSION_PARAM } from "@/lib/lessons/lesson-player-params";
import { takeStudyNavigation } from "@/lib/lessons/wait-for-user-activation";
import { getLevelCheckHref } from "@/lib/placement-test/level-check-href";
import { type LessonOpening } from "@/lib/session/lesson-opening";
import { SESSION_BLOCK_PARAM } from "@/lib/session/session-block-param";
import { type LessonSituations } from "@/lib/situations/load-lesson-situations";
import { situationAdaptersFor } from "@/lib/situations/situation-adapters";
import { trackEvent } from "@zoonk/core/analytics/client";
import { type ChallengeTeam } from "@zoonk/core/library/challenges/challenge-team";
import { type Presentation } from "@zoonk/core/library/presentations/contract";
import { type PlayerLessonOrder } from "@zoonk/core/profile/lens/lens-contract";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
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
import { SituationHostProvider } from "@zoonk/player/lesson/steps/simulation/situation-host";
import { type LessonTutorWords } from "@zoonk/player/questions/tutor-suggestion-words";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { useMemo } from "react";
import { createAdapters } from "./lesson-player-adapters";

export type LessonRouting = Pick<LessonPlayerRoutes, "exit" | "exitTo" | "nextLesson">;

const DEFAULT_ROUTING: LessonRouting = { exit: "/", exitTo: null, nextLesson: null };

const NO_SAVED_RUNS = {};
const NO_WORLDS: LessonSituations["worlds"] = [];

type LessonPlayerClientProps = {
  presentation?: Presentation | null;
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
  presentation,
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
        presentation,
        studySessionId,
        targetLanguage: lesson.targetLanguage,
      }),
    [
      learnerId,
      lesson.id,
      lesson.targetLanguage,
      lessonGoalId,
      presentation,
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
