import { LazyLessonPlayer } from "@/app/[lang]/explain/[goalId]/lazy-lesson-player";
import { getNotFoundMetadata } from "@/components/errors/not-found-page";
import { TaskNotFound } from "@/components/learn/task-not-found";
import { TaskStudyBlockSkip } from "@/components/session/task-study-block-skip";
import { getTutorViewer } from "@/lib/learn/tutor-viewer";
import { STUDY_SESSION_PARAM } from "@/lib/lessons/lesson-player-params";
import { readLessonWritingRequest } from "@/lib/lessons/lesson-writing-href";
import { type LessonRequest } from "@/lib/lessons/use-lesson-writing";
import {
  FIRST_ANSWER_PARAM,
  LESSON_GOAL_PARAM,
  type LessonOrigin,
  ORIGIN_PARAM,
  readLessonOrigin,
} from "@/lib/public/public-hrefs";
import { readLessonOpening } from "@/lib/session/lesson-opening";
import { readStopSkip } from "@/lib/session/read-stop-skip";
import { loadLessonSituations } from "@/lib/situations/load-lesson-situations";
import { REPLAY_STEP_PARAM, getReplayPlace } from "@/lib/situations/replay-place";
import { getActiveGoalId } from "@zoonk/core/goals/get-active-goal-id";
import { getFinishedLessonStudyBlock } from "@zoonk/core/lesson-player/get-finished-study-block";
import { getLessonVisit } from "@zoonk/core/lesson-player/get-lesson-progress";
import {
  type PlayableLibraryLessonResult,
  getLibraryLessonOutline,
  getPlayableLibraryLesson,
} from "@zoonk/core/lesson-player/get-playable-library-lesson";
import { getLessonPresentation } from "@zoonk/core/library/presentations/lesson-presentation";
import { getLessonGoalConnection } from "@zoonk/core/plans/get-lesson-goal-connection";
import { getLearningProfile } from "@zoonk/core/profile/get-learning-profile";
import { getLessonOrder } from "@zoonk/core/profile/lens/get-lesson-order";
import { getSession } from "@zoonk/core/users/get-session";
import { getLessonFit } from "@zoonk/core/view-models/onboarding/get-lesson-fit";
import { LessonSkeleton } from "@zoonk/learn/_components/lesson-skeleton";
import { TaskSkeleton } from "@zoonk/learn/_components/task-layout";
import { DrawnMath } from "@zoonk/learn/rich-text/drawn-math";
import { wordLessonTutor } from "@zoonk/player/questions/tutor-suggestion-words";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { type ComponentProps, Suspense } from "react";
import {
  LazyGuestLessonPlayer,
  LazyLessonGuestGate,
  LazyWaitLessonPlayer,
} from "./lazy-lesson-states";
import {
  getLessonChallengeTeam,
  getRouting,
  isGuestLesson,
  isTriedLesson,
  loadWaiting,
  readOpenedFrom,
} from "./lesson-page-reads";
import { LessonWaitingView } from "./lesson-waiting-view";

type Props = PageProps<"/[lang]/learn/[lessonId]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lessonId } = await params;
  const lesson = await getLibraryLessonOutline({ lessonId });

  if (!lesson) {
    return getNotFoundMetadata();
  }

  // The player is the app, not a page to find: the public lesson page is the one search indexes.
  return { robots: { follow: false, index: false }, title: lesson.title };
}

function LessonPlayerSkeleton() {
  return (
    <TaskSkeleton aside menu="lesson" progress title={<Skeleton className="h-4 w-40" />}>
      <LessonSkeleton />
    </TaskSkeleton>
  );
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
  initialRequest,
  origin,
  result,
  waiting,
}: {
  goalId: string | null;
  inSession: boolean;
  initialRequest: LessonRequest;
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
      initialRequest={initialRequest}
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
    | "goalId"
    | "guestRuns"
    | "order"
    | "presentation"
    | "saved"
    | "situations"
    | "startsForGoalId"
    | "tutorWords"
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

  const skipRead = inSession
    ? readStopSkip((stop) => stop.lessonId === lessonId)
    : Promise.resolve(null);

  const lessonRead = getPlayableLibraryLesson({ lessonId });
  const sessionRead = getSession();
  const goalRead = getActiveGoalId();
  const originRead = readOpenedFrom({ lessonId, origin: openedFrom });

  const finishedBlockRead = getFinishedLessonStudyBlock({ lessonId, sessionId: studySessionId });

  const lessonDetailsRead = lessonRead.then((lessonResult) => {
    const lesson = lessonResult?.status === "ready" ? lessonResult.lesson : null;

    return Promise.all([
      getLessonChallengeTeam(lesson && { lesson }),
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
    { guestRuns, optionalStepIds, place, resume, saved },
    tutor,
    [challengeTeam, tutorWords, waiting, goalConnection],
    routing,
    skip,
    { origin, waitingGoal },
    order,
    situations,
    presentation,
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
    getLessonOrder(),
    Promise.all([lessonRead, goalRead]).then(([lessonResult, activeGoalId]) =>
      loadLessonSituations({
        goalId: activeGoalId,
        lesson: lessonResult?.status === "ready" ? lessonResult.lesson : null,
      }),
    ),
    Promise.all([lessonRead, goalRead]).then(([lessonResult, activeGoalId]) =>
      activeGoalId && lessonResult?.status === "ready"
        ? getLessonPresentation({ goalId: activeGoalId, lessonId })
        : null,
    ),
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
          initialRequest={readLessonWritingRequest(query)}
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
            guestRuns,
            order,
            presentation,
            saved,
            situations,
            startsForGoalId: origin?.kind === "wait" ? origin.goalId : null,
            tutorWords,
          }}
          played={{
            challengeTeam,
            firstAnswer,
            learnerId: session?.user.id ?? null,
            lesson: result.lesson,
            optionalStepIds,
            place: getReplayPlace(result.lesson, query[REPLAY_STEP_PARAM]) ?? place,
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

export default function LearnLessonPage(props: Props) {
  return (
    <Suspense fallback={<LessonPlayerSkeleton />}>
      <LessonPlayerContent {...props} />
    </Suspense>
  );
}
