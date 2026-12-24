import "server-only";
import { type Goal, type TransactionClient, queryRows, sql } from "@zoonk/db";
import { loadCoursePlacementPlan } from "../../_utils/goal-skill-graph";
import { COURSE_QUESTION_LIMIT } from "../course-search";
import { getTestMinutes } from "../test-minutes";
import { readCourseProbes } from "./course-placement-bank";
import { getCourseOffer, getTopicsAhead } from "./placement-attempt-record";

export async function loadCoursePlacementTopics(goalId: string, tx?: TransactionClient) {
  return getTopicsAhead(await loadCoursePlacementPlan(goalId, { tx }));
}

/** No plan yet, or the empty one goal creation saves before its build replaces it. */
async function isPlanPending(goalId: string): Promise<boolean> {
  const [plan] = await queryRows(
    sql`
    SELECT build_failed_at IS NULL AND COALESCE(graph -> 'skills', '[]'::jsonb) = '[]'::jsonb AS pending
    FROM plans WHERE goal_id = ${goalId}::uuid`,
    { pending: "pg/bool@1" },
  );

  return plan?.pending ?? true;
}

/**
 * The course test a learner can take, whether or not its questions are written yet: an open test
 * waits for them. While the plan is still being built, it's the longest test. Pending is read
 * first, so a plan saved between the two reads still offers a test.
 */
export async function readCoursePlacementOffer(
  goal: Pick<Goal, "details" | "id" | "userId" | "examBlueprintId">,
) {
  if (await isPlanPending(goal.id)) {
    return {
      estimatedMinutes: getTestMinutes(COURSE_QUESTION_LIMIT),
      questions: COURSE_QUESTION_LIMIT,
    };
  }

  const { ahead, possible } = await readCourseProbes(goal);
  return possible ? getCourseOffer(ahead.length) : null;
}
