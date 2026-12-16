import "server-only";
import { prisma, sql } from "@zoonk/db";
import { completedLessonRuns } from "../../../completed-lessons/_utils/completed-lesson-runs";
import { readLessonGoalIds } from "../../facts/lesson-goal-ids";

export type LearnerFacts = {
  /** The blueprint each goal names, by goal id. */
  blueprintNames: Record<string, string>;
  currentEnergy: number | null;
  hasCertificates: boolean;
  /** A finished lesson under any goal or none. */
  hasCompletedLesson: boolean;
  lastActiveAt: Date | null;
  /** The goals with a completed or a saved lesson to list. */
  lessonGoalIds: string[];
  lessonsCompleted: number;
  /** The learner's speaking score, by language. */
  speakingScores: Record<string, number>;
  totalBrainPower: bigint | null;
};

export async function loadLearnerFacts(userId: string, localDate: string): Promise<LearnerFacts> {
  const [lessonGoalIds, rows] = await Promise.all([
    readLessonGoalIds(userId),
    prisma.$queryRaw<Omit<LearnerFacts, "lessonGoalIds">[]>`
    SELECT
      up.current_energy AS "currentEnergy",
      up.total_brain_power AS "totalBrainPower",
      up.last_active_at AS "lastActiveAt",
      (
        SELECT coalesce(json_object_agg(g.id, b.name), '{}'::json)
        FROM goals g JOIN exam_blueprints b ON b.id = g.exam_blueprint_id
        WHERE g.user_id = u.id
      ) AS "blueprintNames",
      EXISTS (SELECT 1 FROM certificates c WHERE c.user_id = u.id) AS "hasCertificates",
      EXISTS (${completedLessonRuns({ goalId: null, userId: sql`u.id` })}) AS "hasCompletedLesson",
      (
        SELECT coalesce(json_object_agg(l.language, l.score), '{}'::json)
        FROM language_skill_levels l WHERE l.user_id = u.id AND l.skill = 'speaking'
      ) AS "speakingScores",
      coalesce(d.lessons_completed, 0) AS "lessonsCompleted"
    FROM (SELECT ${userId}::uuid AS id) u
    LEFT JOIN daily_progress d ON d.user_id = u.id AND d.date = ${localDate}::date
    LEFT JOIN user_progress up ON up.user_id = u.id`,
  ]);

  const [row] = rows;

  if (!row) {
    throw new Error("The learner's facts read returned no row");
  }

  return { ...row, lessonGoalIds };
}
