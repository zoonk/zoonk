import { getActiveGoalId } from "@zoonk/core/goals/get-active-goal-id";
import { getFinishedLessonStudyBlock } from "@zoonk/core/lesson-player/get-finished-study-block";
import { getLessonVisit } from "@zoonk/core/lesson-player/get-lesson-progress";
import {
  type PlayableLibraryLessonResult,
  getPlayableLibraryLesson,
} from "@zoonk/core/lesson-player/get-playable-library-lesson";
import { getLessonGoalConnection } from "@zoonk/core/plans/get-lesson-goal-connection";
import { getLearningProfile } from "@zoonk/core/profile/get-learning-profile";
import { getLearnerSession } from "@zoonk/core/users/get-session";
import { getLessonFit } from "@zoonk/core/view-models/onboarding/get-lesson-fit";
import { DrawnMath } from "@zoonk/learn/rich-text/drawn-math";
import { wordLessonTutor } from "@zoonk/player/questions/tutor-suggestion-words";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { type ComponentProps, Suspense } from "react";
import { getNotFoundMetadata } from "../components/errors/not-found-page";
import { TaskNotFound } from "../components/learn/task-not-found";
import { TaskStudyBlockSkip } from "../components/session/task-study-block-skip";
import { LazyLessonPlayer } from "../explain/lazy-lesson-player";
import { type RouteProps } from "../i18n/route-props";
import { getTutorViewer } from "../lib/learn/tutor-viewer";
import {
  FIRST_ANSWER_PARAM,
  LESSON_GOAL_PARAM,
  type LessonOrigin,
  ORIGIN_PARAM,
  readLessonOrigin,
} from "../lib/lessons/lesson-origin";
import { STUDY_SESSION_PARAM } from "../lib/lessons/lesson-player-params";
import { readLessonOpening } from "../lib/session/lesson-opening";
import { readLessonSkip } from "../lib/session/read-stop-skip";
import {
  LazyGuestLessonPlayer,
  LazyLessonGuestGate,
  LazyWaitLessonPlayer,
} from "./lazy-lesson-states";
import {
  getRouting,
  isGuestLesson,
  isTriedLesson,
  loadWaiting,
  readOpenedFrom,
} from "./lesson-page-reads";
import { LessonPlayerSkeleton } from "./lesson-player-skeleton";
import { LessonWaitingView } from "./lesson-waiting-view";

type Props = RouteProps<"lessonId">;

export async function getLearnLessonMetadata({ params }: Props): Promise<Metadata> {
  const { lessonId } = await params;
  const result = await getPlayableLibraryLesson({ lessonId });

  if (!result) {
    return getNotFoundMetadata();
  }

  // The player is the app, not a page to find: the public lesson page is the one search indexes.
  return { robots: { follow: false, index: false }, title: result.lesson.title };
}

function readPlayerQuery(query: Awaited<Props["searchParams"]>) {
  const firstAnswer = query[FIRST_ANSWER_PARAM];
  const sessionParam = query[STUDY_SESSION_PARAM];

  const opening = readLessonOpening(query);

  return {
    firstAnswer: typeof firstAnswer === "string" ? firstAnswer : null,
    inSession: opening !== null || isUuid(sessionParam),
    openedFrom: readLessonOrigin(query[ORIGIN_PARAM], query[LESSON_GOAL_PARAM]),
    opening,
    studySessionId: isUuid(sessionParam) ? sessionParam : null,
  };
}

function LessonWithoutScreens({
  goalId,
  inSession,
  origin,
  result,
  waiting,
}: {
  goalId: string | null;
  inSession: boolean;
  origin: LessonOrigin | null;
  result: Exclude<PlayableLibraryLessonResult, { status: "ready" }>;
  waiting: Awaited<ReturnType<typeof loadWaiting>>;
}) {
  if (result.status === "sessionRequired") {
    return <LazyLessonGuestGate exitHref={origin?.path ?? "/"} lesson={result.lesson} />;
  }

  return (
    <LessonWaitingView
      goalId={goalId}
      inSession={inSession}
      lesson={result.lesson}
      origin={origin?.path ?? null}
      readyLessons={waiting.readyLessons}
      waiting={waiting.waiting}
    />
  );
}

type PlayerProps = ComponentProps<typeof LazyLessonPlayer>;

function PlayedLesson({
  guest,
  learner,
  played,
  session,
  waitingGoal,
}: {
  guest: Pick<ComponentProps<typeof LazyGuestLessonPlayer>, "fit" | "tried"> | null;
  learner: Pick<
    PlayerProps,
    "goalId" | "guestIds" | "guestRuns" | "saved" | "startsForGoalId" | "tutorWords"
  >;
  played: Omit<PlayerProps, "studySessionId">;
  session: Pick<PlayerProps, "finishedBlockId" | "opening" | "studySessionId" | "tutorAsksWhy">;
  waitingGoal: ComponentProps<typeof LazyWaitLessonPlayer>["goal"] | null;
}) {
  if (guest) {
    return <LazyGuestLessonPlayer {...played} {...guest} studySessionId={null} />;
  }

  return waitingGoal ? (
    <LazyWaitLessonPlayer {...played} {...learner} goal={waitingGoal} studySessionId={null} />
  ) : (
    <LazyLessonPlayer {...played} {...learner} {...session} />
  );
}

async function LessonPlayerContent({ params, searchParams }: Props) {
  const [{ lessonId }, query] = await Promise.all([params, searchParams]);

  const { firstAnswer, inSession, opening, openedFrom, studySessionId } = readPlayerQuery(query);

  const skipRead = inSession ? readLessonSkip(lessonId) : Promise.resolve(null);

  const lessonRead = getPlayableLibraryLesson({ lessonId });
  const sessionRead = getLearnerSession();
  const goalRead = getActiveGoalId();
  const originRead = readOpenedFrom({ lessonId, origin: openedFrom });

  const finishedBlockRead = getFinishedLessonStudyBlock({ lessonId, sessionId: studySessionId });

  const lessonDetailsRead = lessonRead.then((lessonResult) => {
    const lesson = lessonResult?.status === "ready" ? lessonResult.lesson : null;

    return Promise.all([
      lesson ? wordLessonTutor(lesson.language) : undefined,
      loadWaiting(lessonResult),
      lesson ? getLessonGoalConnection({ lessonId }) : null,
    ]);
  });

  const routingRead = Promise.all([lessonRead, sessionRead, goalRead, originRead]).then(
    ([lessonResult, lessonSession, activeGoalId, { origin: from }]) =>
      getRouting({
        inSession,
        isGuest: isGuestLesson({
          goalId: activeGoalId,
          origin: from,
          session: lessonSession,
          studySessionId,
        }),
        lesson: lessonResult?.status === "ready" ? lessonResult.lesson : null,
        origin: from,
      }),
  );

  const [
    result,
    session,
    profile,
    goalId,
    fit,
    finishedBlockId,
    { guestIds, guestRuns, openers, optionalStepIds, place, resume, saved },
    tutor,
    [tutorWords, waiting, goalConnection],
    routing,
    skip,
    { origin, waitingGoal },
  ] = await Promise.all([
    lessonRead,
    sessionRead,
    getLearningProfile(),
    goalRead,
    getLessonFit({ lessonId }),
    finishedBlockRead,
    getLessonVisit({ lessonId }),
    getTutorViewer(),
    lessonDetailsRead,
    routingRead,
    skipRead,
    originRead,
  ]);

  if (!result) {
    return <TaskNotFound />;
  }

  if (result.status !== "ready") {
    return (
      <TaskStudyBlockSkip offer={skip}>
        <LessonWithoutScreens
          goalId={goalId}
          inSession={inSession}
          origin={origin}
          result={result}
          waiting={waiting}
        />
      </TaskStudyBlockSkip>
    );
  }

  return (
    <TaskStudyBlockSkip offer={skip}>
      <DrawnMath content={result.lesson}>
        <PlayedLesson
          guest={
            isGuestLesson({ goalId, origin, session, studySessionId })
              ? { fit, tried: isTriedLesson(origin, goalId) }
              : null
          }
          learner={{
            goalId,
            guestIds,
            guestRuns,
            saved,
            startsForGoalId: origin?.kind === "wait" ? origin.goalId : null,
            tutorWords,
          }}
          played={{
            firstAnswer,
            isGuest: session?.user.isAnonymous === true,
            learnerId: session?.user.id ?? null,
            leftHanded: profile?.leftHanded ?? false,
            lesson: result.lesson,
            openers,
            optionalStepIds,
            place,
            resume,
            routing,
            soundsEnabled: profile?.soundsEnabled ?? true,
            tutor,
          }}
          session={{
            finishedBlockId,
            opening,
            studySessionId,
            tutorAsksWhy: goalConnection !== null,
          }}
          waitingGoal={waitingGoal}
        />
      </DrawnMath>
    </TaskStudyBlockSkip>
  );
}

export function LearnLessonPage(props: Props) {
  return (
    <Suspense fallback={<LessonPlayerSkeleton />}>
      <LessonPlayerContent {...props} />
    </Suspense>
  );
}
