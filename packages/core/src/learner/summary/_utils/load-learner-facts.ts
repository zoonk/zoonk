import "server-only";
import { db, sql } from "@zoonk/db";
import { completedLessonRuns } from "../../../completed-lessons/_utils/completed-lesson-runs";
import { readLessonGoalIds } from "../../facts/lesson-goal-ids";

export type LearnerFacts = {
  currentEnergy: number | null;
  hasCertificates: boolean;
  /** A finished lesson under any goal or none. */
  hasCompletedLesson: boolean;
  lastActiveAt: Date | null;
  /** The goals with a completed or a saved lesson to list. */
  lessonGoalIds: string[];
  lessonsCompleted: number;
  totalBrainPower: bigint | null;
};

export async function loadLearnerFacts(userId: string, localDate: string): Promise<LearnerFacts> {
  const [lessonGoalIds, [facts]] = await Promise.all([
    readLessonGoalIds(userId),
    db
      .execute<Omit<LearnerFacts, "lessonGoalIds">>(sql`
    SELECT
      up.current_energy AS "currentEnergy",
      up.total_brain_power AS "totalBrainPower",
      up.last_active_at AS "lastActiveAt",
      EXISTS (SELECT 1 FROM certificates c WHERE c.user_id = u.id) AS "hasCertificates",
      EXISTS (${completedLessonRuns({ goalId: null, userId: sql`u.id` })}) AS "hasCompletedLesson",
      coalesce(d.lessons_completed, 0) AS "lessonsCompleted"
    FROM (SELECT ${userId}::uuid AS id) u
    LEFT JOIN daily_progress d ON d.user_id = u.id AND d.date = ${localDate}::date
    LEFT JOIN user_progress up ON up.user_id = u.id`)
      .then(({ rows }) => rows),
  ]);

  if (!facts) {
    throw new Error("The learner's facts read returned no row");
  }

  return { ...facts, lessonGoalIds };
}
