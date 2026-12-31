import "server-only";
import { type Goal, db, sql } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getUserProgressCacheTag } from "../../cache/tags";
import { completedLessonRuns } from "../../completed-lessons/_utils/completed-lesson-runs";
import { getMockOptions } from "../../exams/mocks/get-mock-options";
import { countCalls } from "../../language/conversations/count-calls";
import { readLessonGoalIds } from "../../learner/facts/lesson-goal-ids";
import { listGoalMindMaps } from "../../mind-maps/list-goal-mind-maps";
import { hasChapterMindMaps } from "../../mind-maps/mind-map-contract";
import { listOwnMindMaps } from "../../mind-maps/own-mind-maps";
import { loadMistakePracticeAvailability } from "../../mistakes/mistake-availability";
import { getLearnerSession } from "../../users/get-session";
import { resolveViewGoal } from "../_utils/resolve-view-goal";
import { type PracticeInput, type PracticeView } from "./practice-contract";

export type PracticeResult =
  | { practice: PracticeView; status: "ready" }
  | { status: "notFound" | "unauthorized" };

const NO_GOALS: string[] = [];

async function countLessons({
  goal,
  organizationId,
  userId,
}: {
  goal: Goal | null;
  organizationId?: string;
  userId: string;
}): Promise<PracticeView["lessons"]> {
  const [{ rows }, listed] = await Promise.all([
    db.execute<{ count: number }>(sql`
      SELECT count(DISTINCT run.lesson_id)::int AS count
      FROM (${completedLessonRuns({
        goalId: goal ? sql`${goal.id}::uuid` : null,
        organizationId,
        userId: sql`${userId}::uuid`,
      })}) run`),
    goal ? readLessonGoalIds(userId) : NO_GOALS,
  ]);

  const count = rows[0]?.count ?? 0;
  const isListed = count > 0 || listed.some((id) => id === goal?.id);

  return isListed ? { count } : null;
}

/** As the page's own tabs count them: the learner's, their chapters' and their lessons'. */
async function countMindMaps(goal: Goal | null): Promise<number> {
  const [own, goals] = await Promise.all([
    listOwnMindMaps(),
    goal && hasChapterMindMaps(goal.kind) ? listGoalMindMaps({ goalId: goal.id }) : null,
  ]);

  const { chapters, lessonGroups } =
    goals?.status === "ready" ? goals.mindMaps : { chapters: [], lessonGroups: [] };

  return (
    (own.status === "ready" ? own.mindMaps.length : 0) +
    chapters.filter(({ status }) => status === "ready").length +
    lessonGroups.reduce((total, { count }) => total + count, 0)
  );
}

/** The whole exam, or the first of its days, as the chooser lists it. */
async function readMock(goal: Goal | null): Promise<PracticeView["mock"]> {
  if (goal?.kind !== "exam") {
    return null;
  }

  const result = await getMockOptions({ goalId: goal.id });

  if (result.status !== "ready") {
    return null;
  }

  const { options } = result.view;
  const whole = options.find(({ kind }) => kind === "full") ?? options[0];

  return whole ? { minutes: Math.max(1, Math.round(whole.minutes)) } : null;
}

/**
 * What the signed-in learner can practice besides what's next, with how much each page holds, for
 * one of their goals or, without any, for everything they've done. It only reads.
 */
export async function getPractice({ goalId }: PracticeInput = {}): Promise<PracticeResult> {
  "use cache: private";

  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;
  cacheTag(getUserProgressCacheTag(userId));

  const resolved = await resolveViewGoal(goalId);

  if (resolved.status === "notFound" || resolved.status === "unauthorized") {
    return { status: resolved.status };
  }

  const goal = resolved.status === "ready" ? resolved.goal : null;

  const [mistakes, lessons, mindMaps, mock, calls] = await Promise.all([
    loadMistakePracticeAvailability({ goalId: goal?.id, userId }),
    countLessons({ goal, organizationId: session.site?.organizationId, userId }),
    countMindMaps(goal),
    readMock(goal),
    goal?.kind === "language" && goal.targetLanguage
      ? countCalls({ goalId: goal.id, userId })
      : null,
  ]);

  return {
    practice: {
      calls: calls === null ? null : { count: calls },
      ...(goal?.kind === "exam" && { exam: true }),
      goalId: goal?.id ?? null,
      lessons,
      mindMaps: { count: mindMaps },
      mistakes: { count: mistakes.size },
      mock,
    },
    status: "ready",
  };
}
