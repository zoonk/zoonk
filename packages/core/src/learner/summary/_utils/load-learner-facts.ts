import "server-only";
import { queryRows, sql } from "@zoonk/db";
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
  const [lessonGoalIds, rows] = await Promise.all([
    readLessonGoalIds(userId),
    queryRows(
      sql`
    SELECT
      up.current_energy AS "currentEnergy",
      up.total_brain_power AS "totalBrainPower",
      up.last_active_at AS "lastActiveAt",
      EXISTS (SELECT 1 FROM certificates c WHERE c.user_id = u.id) AS "hasCertificates",
      EXISTS (${completedLessonRuns({ goalId: null, userId: sql`u.id` })}) AS "hasCompletedLesson",
      coalesce(d.lessons_completed, 0) AS "lessonsCompleted"
    FROM (SELECT ${userId}::uuid AS id) u
    LEFT JOIN daily_progress d ON d.user_id = u.id AND d.date = ${localDate}::date
    LEFT JOIN user_progress up ON up.user_id = u.id`,
      {
        currentEnergy: { codecId: "pg/float8@1", nullable: true },
        hasCertificates: "pg/bool@1",
        hasCompletedLesson: "pg/bool@1",
        lastActiveAt: { codecId: "pg/timestamp-date@1", nullable: true },
        lessonsCompleted: "pg/int4@1",
        totalBrainPower: { codecId: "pg/int8@1", nullable: true },
      },
    ),
  ]);

  const [row] = rows;

  if (!row) {
    throw new Error("The learner's facts read returned no row");
  }

  return { ...row, lessonGoalIds };
}
