import "server-only";
import { getActiveGoalId } from "@zoonk/core/goals/get-active-goal-id";
import { type PlayableLibraryLessonResult } from "@zoonk/core/lesson-player/get-playable-library-lesson";
import { type PlayableLibraryLesson } from "@zoonk/core/lesson-player/playable-lesson";
import { getLessonWaitingState } from "@zoonk/core/lookahead/get-lesson-waiting-state";
import { type getLearnerSession } from "@zoonk/core/users/get-session";
import { getPathOnboarding } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { type LessonOrigin } from "../lib/lessons/lesson-origin";
import {
  NO_READY_LESSONS,
  readFirstLessonReadyLessons,
} from "../lib/ready-lessons/read-ready-lessons";
import { type LessonRouting } from "./lesson-player-client";
import { getLessonRouting } from "./lesson-routing";
import { type WaitingGoal } from "./wait-lesson-player";

export async function loadWaiting(result: PlayableLibraryLessonResult | null) {
  if (result?.status !== "notGenerated") {
    return { readyLessons: NO_READY_LESSONS, waiting: null };
  }

  const lessonId = result.lesson.id;

  const [waiting, readyLessons] = await Promise.all([
    getLessonWaitingState({ lessonId }),
    getActiveGoalId().then((goalId) => readFirstLessonReadyLessons({ goalId, lessonId })),
  ]);

  return { readyLessons, waiting };
}

/**
 * A link from a goal's wait opened by anyone but its learner is a lesson tried like any other, since
 * that goal's pages aren't theirs.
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

  const { firstLesson, generationId, goal, guide } = result.onboarding;

  return {
    origin,
    waitingGoal:
      firstLesson?.id === lessonId
        ? null
        : {
            firstLesson,
            generationId,
            goalId: goal.id,
            hold: guide.lesson.hold,
            home: origin.path === "/learn",
            kind: goal.kind,
            name: goal.displayName,
          },
  };
}

const SESSION_ROUTING: LessonRouting = { exit: "/learn", exitTo: null, nextLesson: null };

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

export function isTriedLesson(origin: LessonOrigin | null, goalId: string | null): boolean {
  return origin?.kind === "entry" || (origin?.path === "/learn" && goalId === null);
}

/**
 * The ending that builds a plan is for a lesson with none behind it: one a visitor opened from a
 * public catalog page, or anyone tried where a goal is typed. A guest who opened it inside the app
 * (Learn, Your lessons, their chapters) already has a goal.
 */
export function isGuestLesson({
  goalId,
  origin,
  session,
  studySessionId,
}: {
  goalId: string | null;
  origin: LessonOrigin | null;
  session: Awaited<ReturnType<typeof getLearnerSession>>;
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
