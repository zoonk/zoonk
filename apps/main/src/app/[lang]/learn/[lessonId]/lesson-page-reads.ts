import "server-only";
import { listFirstLessonSampleLessons } from "@/lib/goals/sample-lessons";
import { type LessonOrigin } from "@/lib/public/public-hrefs";
import { getActiveGoalId } from "@zoonk/core/goals/get-active-goal-id";
import { type PlayableLibraryLessonResult } from "@zoonk/core/lesson-player/get-playable-library-lesson";
import { type PlayableLibraryLesson } from "@zoonk/core/lesson-player/playable-lesson";
import { getChallengeTeam } from "@zoonk/core/library/challenges/get-challenge-team";
import { getLessonWaitingState } from "@zoonk/core/lookahead/get-lesson-waiting-state";
import { type getSession } from "@zoonk/core/users/get-session";
import { getPathOnboarding } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { type LessonRouting } from "./lesson-player-client";
import { getLessonRouting } from "./lesson-routing";
import { type WaitingGoal } from "./wait-lesson-player";

export async function getLessonChallengeTeam(played: { lesson: PlayableLibraryLesson } | null) {
  const lesson = played?.lesson;

  if (!lesson?.steps.some((step) => step.kind === "challenge")) {
    return null;
  }

  const outcome = await getChallengeTeam({ lessonId: lesson.id });
  return outcome.status === "ready" ? outcome.team : null;
}

export async function loadWaiting(result: PlayableLibraryLessonResult | null) {
  if (result?.status !== "notGenerated") {
    return { sampleLessons: [], waiting: null };
  }

  const lessonId = result.lesson.id;

  const [waiting, sampleLessons] = await Promise.all([
    getLessonWaitingState({ lessonId }),
    getActiveGoalId().then((goalId) => listFirstLessonSampleLessons({ goalId, lessonId })),
  ]);

  return { sampleLessons, waiting };
}

/**
 * Where the lesson was opened from, and the goal whose own first lesson is being written meanwhile,
 * unless this lesson is that one. A link from a goal's wait opened by anyone but its learner is a
 * lesson tried like any other, since that goal's pages aren't theirs.
 */
export async function readOpenedFrom({
  lessonId,
  origin,
}: {
  lessonId: string;
  origin: LessonOrigin | null;
}): Promise<{ origin: LessonOrigin | null; waitingGoal: WaitingGoal | null }> {
  if (origin?.kind !== "wait") {
    return { origin, waitingGoal: null };
  }

  const result = await getPathOnboarding({ goalId: origin.goalId });

  if (result.status !== "ready") {
    return { origin: { kind: "entry", path: "/start" }, waitingGoal: null };
  }

  const { firstLesson, generationId, goal } = result.onboarding;

  return {
    origin,
    waitingGoal:
      firstLesson?.id === lessonId
        ? null
        : { firstLesson, generationId, goalId: goal.id, kind: goal.kind, name: goal.displayName },
  };
}

const SESSION_ROUTING: LessonRouting = { exit: "/today", exitTo: null, nextLesson: null };

/** A catalog page is gone back to only for a lesson without a chapter; an app place always. */
export async function getRouting({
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

  if (isGuest || !lesson || origin?.kind === "app" || origin?.kind === "wait") {
    return fromPage;
  }

  const routing = await getLessonRouting({
    chapterId: lesson.chapter?.id ?? null,
    lessonId: lesson.id,
  });

  return routing.exitTo === null && fromPage ? fromPage : routing;
}

/** Opened where a goal is typed, with no goal behind it. */
export function isTriedLesson(origin: LessonOrigin | null, goalId: string | null): boolean {
  return origin?.kind === "entry" || (origin?.path === "/today" && goalId === null);
}

/**
 * The ending that builds a plan is for a lesson with none behind it: one a visitor opened from a
 * public catalog page, or anyone tried where a goal is typed. A guest who opened it inside the app
 * (Today, Your lessons, their chapters) already has a goal.
 */
export function isGuestLesson({
  goalId,
  origin,
  session,
  studySessionId,
}: {
  goalId: string | null;
  origin: LessonOrigin | null;
  session: Awaited<ReturnType<typeof getSession>>;
  studySessionId: string | null;
}): boolean {
  if (!session || studySessionId !== null) {
    return false;
  }

  return (
    isTriedLesson(origin, goalId) ||
    (Boolean(session.user.isAnonymous) && origin?.kind === "catalog")
  );
}
