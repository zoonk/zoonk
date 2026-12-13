import "server-only";
import { prisma, sql } from "@zoonk/db";
import { completedLessonRuns } from "../../../completed-lessons/_utils/completed-lesson-runs";
import { savedLessonsForGoal } from "../../../saved-lessons/_utils/saved-lessons-for-goal";

export type LearnerFacts = {
  currentEnergy: number | null;
  hasCertificates: boolean;
  lastActiveAt: Date | null;
  /** The goals with a completed or a saved lesson to list. */
  lessonGoalIds: string[];
  lessonsCompleted: number;
  totalBrainPower: bigint | null;
};

export async function loadLearnerFacts(userId: string, localDate: string): Promise<LearnerFacts> {
  const rows = await prisma.$queryRaw<LearnerFacts[]>`
    SELECT
      up.current_energy AS "currentEnergy",
      up.total_brain_power AS "totalBrainPower",
      up.last_active_at AS "lastActiveAt",
      (
        SELECT coalesce(json_agg(g.id), '[]'::json)
        FROM goals g
        WHERE g.user_id = u.id AND g.status <> 'archived'
          AND (
            EXISTS (${completedLessonRuns({ goalId: sql`g.id`, userId: sql`u.id` })})
            OR EXISTS (${savedLessonsForGoal({ goalId: sql`g.id`, userId: sql`u.id` })})
          )
      ) AS "lessonGoalIds",
      EXISTS (SELECT 1 FROM certificates c WHERE c.user_id = u.id) AS "hasCertificates",
      coalesce(d.lessons_completed, 0) AS "lessonsCompleted"
    FROM (SELECT ${userId}::uuid AS id) u
    LEFT JOIN daily_progress d ON d.user_id = u.id AND d.date = ${localDate}::date
    LEFT JOIN user_progress up ON up.user_id = u.id`;

  const [row] = rows;

  if (!row) {
    throw new Error("The learner's facts read returned no row");
  }

  return row;
}
