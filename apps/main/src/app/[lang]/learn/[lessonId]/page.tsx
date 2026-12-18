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
import { type PlayableLibraryLesson } from "@zoonk/core/lesson-player/playable-lesson";
import { getChallengeTeam } from "@zoonk/core/library/challenges/get-challenge-team";
import { getLessonPresentation } from "@zoonk/core/library/presentations/lesson-presentation";
import { isCaseContent } from "@zoonk/core/library/steps/contract/simulation-content";
import { getWarmUp } from "@zoonk/core/library/warm-ups/get-warm-up";
import { getLessonWaitingState } from "@zoonk/core/lookahead/get-lesson-waiting-state";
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
import { safeAsync } from "@zoonk/utils/error";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { Suspense } from "react";
import { LazyGuestLessonPlayer, LazyLessonGuestGate } from "./lazy-lesson-states";
import { type LessonRouting } from "./lesson-player-client";
import { getLessonRouting } from "./lesson-routing";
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
    opening,
    origin: readLessonOrigin(query[ORIGIN_PARAM]),
    studySessionId: isUuid(sessionParam) ? sessionParam : null,
  };
}

async function getLessonChallengeTeam(played: { lesson: PlayableLibraryLesson } | null) {
  const lesson = played?.lesson;

  if (!lesson?.steps.some((step) => step.kind === "simulation" && isCaseContent(step.content))) {
    return null;
  }

  const outcome = await getChallengeTeam({ lessonId: lesson.id });
  return outcome.status === "ready" ? outcome.team : null;
}

/** The goal's first lesson's warm-up deck is read with the page, so its card paints with it. */
async function loadWaiting(result: PlayableLibraryLessonResult | null) {
  const waiting =
    result?.status === "notGenerated"
      ? await getLessonWaitingState({ lessonId: result.lesson.id })
      : null;

  const warmUpId = waiting?.status === "ready" ? waiting.state.warmUpId : null;

  // The card is optional: a deck that can't be read leaves the wait without it.
  const { data: warmUp } = warmUpId ? await safeAsync(() => getWarmUp(warmUpId)) : { data: null };

  return { waiting, warmUp: warmUp?.status === "ready" ? warmUp.deck : null };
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
      waiting={waiting.waiting}
      warmUp={waiting.warmUp}
    />
  );
}

const SESSION_ROUTING: LessonRouting = { exit: "/today", exitTo: null, nextLesson: null };

/** A catalog page is gone back to only for a lesson without a chapter; an app place always. */
async function getRouting({
  inSession,
  isGuest,
  lesson,
  origin,
}: {
  inSession: boolean;
  isGuest: boolean;
  lesson: PlayableLibraryLesson | null;
  origin: LessonOrigin | null;
}): Promise<LessonRouting | undefined> {
  if (inSession) {
    return SESSION_ROUTING;
  }

  const fromPage = origin ? { exit: origin.path, exitTo: null, nextLesson: null } : undefined;

  if (isGuest || !lesson || origin?.kind === "app") {
    return fromPage;
  }

  const routing = await getLessonRouting({
    chapterId: lesson.chapter?.id ?? null,
    lessonId: lesson.id,
  });

  return routing.exitTo === null && fromPage ? fromPage : routing;
}

/**
 * The visitor's ending ("Build my plan") is only for a lesson opened from a public catalog page; a
 * guest who opened it inside the app (Today, Your lessons, their chapters) already has a goal.
 */
function isGuestLesson({
  origin,
  session,
  studySessionId,
}: {
  origin: LessonOrigin | null;
  session: Awaited<ReturnType<typeof getSession>>;
  studySessionId: string | null;
}): boolean {
  return (
    Boolean(session?.user.isAnonymous) && studySessionId === null && origin?.kind === "catalog"
  );
}

async function LessonPlayerContent({ params, searchParams }: Props) {
  const [{ lessonId }, query] = await Promise.all([params, searchParams]);

  const { firstAnswer, inSession, opening, origin, studySessionId } = readPlayerQuery(query);

  const skipRead = inSession
    ? readStopSkip((stop) => stop.lessonId === lessonId)
    : Promise.resolve(null);

  const lessonRead = getPlayableLibraryLesson({ lessonId });
  const sessionRead = getSession();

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

  const routingRead = Promise.all([lessonRead, sessionRead]).then(([lessonResult, lessonSession]) =>
    getRouting({
      inSession,
      isGuest: isGuestLesson({ origin, session: lessonSession, studySessionId }),
      lesson: lessonResult?.status === "ready" ? lessonResult.lesson : null,
      origin,
    }),
  );

  const [
    result,
    session,
    profile,
    goalId,
    fit,
    finishedBlockId,
    { guestRuns, place, resume, saved },
    tutor,
    [challengeTeam, tutorWords, waiting, goalConnection],
    routing,
    skip,
    order,
    situations,
    presentation,
  ] = await Promise.all([
    lessonRead,
    sessionRead,
    getLearningProfile(),
    getActiveGoalId(),
    getLessonFit({ lessonId }),
    finishedBlockRead,
    getLessonVisit({ lessonId }),
    getTutorViewer(),
    lessonDetailsRead,
    routingRead,
    skipRead,
    getLessonOrder(),
    Promise.all([lessonRead, getActiveGoalId()]).then(([lessonResult, activeGoalId]) =>
      loadLessonSituations({
        goalId: activeGoalId,
        lesson: lessonResult?.status === "ready" ? lessonResult.lesson : null,
      }),
    ),
    Promise.all([lessonRead, getActiveGoalId()]).then(([lessonResult, active]) =>
      active && lessonResult?.status === "ready"
        ? getLessonPresentation({ goalId: active, lessonId })
        : null,
    ),
  ]);

  const isGuest = isGuestLesson({ origin, session, studySessionId });
  const soundsEnabled = profile?.soundsEnabled ?? true;

  const played = result?.status === "ready" ? { lesson: result.lesson } : null;
  const replayPlace = played && getReplayPlace(played.lesson, query[REPLAY_STEP_PARAM]);

  if (!result) {
    return <TaskNotFound />;
  }

  return (
    <TaskStudyBlockSkip offer={skip}>
      <DrawnMath content={played?.lesson}>
        {result.status === "ready" && isGuest && (
          <LazyGuestLessonPlayer
            challengeTeam={challengeTeam}
            firstAnswer={firstAnswer}
            fit={fit}
            learnerId={session?.user.id ?? null}
            lesson={result.lesson}
            place={place}
            resume={resume}
            routing={routing}
            soundsEnabled={soundsEnabled}
            studySessionId={null}
            tutor={tutor}
          />
        )}

        {played && !isGuest && (
          <LazyLessonPlayer
            guestRuns={guestRuns}
            goalId={goalId}
            challengeTeam={challengeTeam}
            firstAnswer={firstAnswer}
            learnerId={session?.user.id ?? null}
            lesson={played.lesson}
            order={order}
            place={replayPlace ?? place}
            resume={resume}
            saved={saved}
            routing={routing}
            presentation={presentation}
            situations={situations}
            finishedBlockId={finishedBlockId}
            opening={opening}
            soundsEnabled={soundsEnabled}
            studySessionId={studySessionId}
            tutor={tutor}
            tutorAsksWhy={goalConnection !== null}
            tutorWords={tutorWords}
          />
        )}

        {result.status !== "ready" && (
          <LessonWithoutScreens
            goalId={goalId}
            inSession={inSession}
            initialRequest={readLessonWritingRequest(query)}
            origin={origin}
            result={result}
            waiting={waiting}
          />
        )}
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
