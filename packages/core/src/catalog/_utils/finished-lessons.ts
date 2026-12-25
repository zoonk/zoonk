import "server-only";
import { db, sql } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getUserProgressCacheTag } from "../../cache/tags";
import { getLearnerScope } from "../../learner/_utils/learner-scope";
import { findCountedGoals } from "../../lesson-player/_utils/lesson-runs";

type FinishedBy = { organizationId?: string | null; userId: string };

/** With a company, what was finished in the learner's goals with it. */
async function findFinishedLessonIds({
  lessonIds,
  organizationId,
  userId,
}: FinishedBy & { lessonIds?: readonly string[] }): Promise<Set<string>> {
  if (lessonIds?.length === 0) {
    return new Set();
  }

  const goalIds = await findCountedGoals(db, { organizationId, userId });
  const counted = goalIds ? sql`AND goal_id = ANY(${sql.param(goalIds)}::uuid[])` : sql``;

  /** Containment uses the JSONB index while allowing other snapshot ids on the same event. */
  const requestedLessons = lessonIds
    ? sql`AND content_ids @> ANY(${sql.param(lessonIds.map((lessonId) => JSON.stringify({ lessonId })))}::jsonb[])`
    : sql``;

  const rows = (
    await db.execute<{ lessonId: string }>(sql`
    SELECT DISTINCT content_ids->>'lessonId' AS "lessonId"
    FROM learning_events
    WHERE user_id = ${userId}::uuid
      AND kind IN ('lesson', 'review')
      AND ended_at IS NOT NULL
      AND content_ids->>'lessonId' IS NOT NULL
      ${counted}
      ${requestedLessons}`)
  ).rows;

  return new Set(rows.map((row) => row.lessonId));
}

export function listFinishedLessonIds({
  organizationId,
  userId,
}: FinishedBy): Promise<Set<string>> {
  return findFinishedLessonIds({ organizationId, userId });
}

export async function loadViewerFinishedLessons(
  lessonIds: readonly string[],
): Promise<{ finishedLessonIds: Set<string>; signedIn: boolean }> {
  const learner = await getLearnerScope();

  if (!learner) {
    return { finishedLessonIds: new Set(), signedIn: false };
  }

  cacheTag(getUserProgressCacheTag(learner.userId));

  return {
    finishedLessonIds: await findFinishedLessonIds({ ...learner, lessonIds }),
    signedIn: true,
  };
}
