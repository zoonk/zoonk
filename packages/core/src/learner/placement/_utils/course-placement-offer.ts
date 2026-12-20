import "server-only";
import { type Goal, type TransactionClient, prisma } from "@zoonk/db";
import { parsePlanGraph } from "../../../plans/path/plan-state";
import { loadCoursePlacementPlan } from "../../_utils/goal-skill-graph";
import { COURSE_QUESTION_LIMIT } from "../course-search";
import { getTestMinutes } from "../test-minutes";
import { readCourseProbes } from "./course-placement-bank";
import { getCourseOffer, getTopicsAhead } from "./placement-attempt-record";

export async function loadCoursePlacementTopics(goalId: string, tx?: TransactionClient) {
  return getTopicsAhead(await loadCoursePlacementPlan(goalId, { tx }));
}

async function isPlanPending(goalId: string): Promise<boolean> {
  const plan = await prisma.plan.findUnique({
    select: { buildFailedAt: true, graph: true },
    where: { goalId },
  });

  return !plan || (plan.buildFailedAt === null && parsePlanGraph(plan.graph).skills.length === 0);
}

/**
 * The course test a learner can take, whether or not its questions are written yet: an open test
 * waits for them. While the plan is still being built, it's the longest test.
 */
export async function readCoursePlacementOffer(
  goal: Pick<Goal, "details" | "id" | "userId" | "examBlueprintId">,
) {
  const { ahead, possible } = await readCourseProbes(goal);

  if (possible) {
    return getCourseOffer(ahead.length);
  }

  return ahead.length === 0 && (await isPlanPending(goal.id))
    ? { estimatedMinutes: getTestMinutes(COURSE_QUESTION_LIMIT), questions: COURSE_QUESTION_LIMIT }
    : null;
}
