import "server-only";
import { type Goal, db, matching, tables } from "@zoonk/db";
import { isListedGoal } from "../goals/_utils/current-goal";
import {
  type GoalPlan,
  getMistakeSkillIds,
  loadGoalPlan,
} from "../learner/_utils/goal-skill-graph";
import { loadPlannedSkillIds } from "../learner/_utils/plan-entries";
import { parsePlanGraph } from "../plans/path/plan-state";
import { visibleMistakeWhere } from "./_utils/visible-mistake";

function listPlannedSkillIds(plan: GoalPlan): string[] {
  return plan.skills.flatMap((skill) => skill.memberSkillIds);
}

/**
 * A goal's notebook holds the mistakes on its skills, and the ones on no goal the learner can
 * open: a miss in a lesson outside every plan, or in a goal since archived or answered, is saved
 * too and has no other notebook to show in. GETs read it through `readNotebookSkillIds`.
 */
export async function loadNotebookSkillIds({
  goal,
  readPlan = (id) => loadGoalPlan(id),
  sharedLibrary = false,
}: {
  goal: Pick<Goal, "id" | "organizationId" | "userId">;
  readPlan?: (goalId: string) => Promise<GoalPlan>;
  /** GETs read the Library's rows for the other goals from shared caches. */
  sharedLibrary?: boolean;
}): Promise<string[]> {
  const { id: goalId, organizationId, userId } = goal;
  const plan = await readPlan(goalId);
  const own = getMistakeSkillIds(plan.skills);

  // What a learner missed outside every plan waits in Zoonk's own goals, never in a company's.
  if (organizationId) {
    return own;
  }

  const outside = await db
    .selectDistinct({ skillId: tables.mistakes.skillId })
    .from(tables.mistakes)
    .where(
      matching.mistakes({
        ...visibleMistakeWhere,
        skillId: { notIn: [...listPlannedSkillIds(plan)] },
        userId,
      }),
    );

  if (outside.length === 0) {
    return own;
  }

  const goals = await db.query.goals.findMany({
    columns: { id: true, kind: true, status: true },
    where: { id: { ne: goalId }, userId },
  });

  const others = goals.filter((other) => isListedGoal(other)).map((other) => other.id);

  // A subject taken out of a plan leaves its path, and its mistakes stay hidden until it's back.
  const [planned, graphs] = await Promise.all([
    loadPlannedSkillIds(others, { sharedLibrary }),
    db.query.plans.findMany({
      columns: { graph: true },
      where: { goalId: { in: [goalId, ...others] } },
    }),
  ]);

  const elsewhere = new Set([
    ...planned,
    ...graphs.flatMap(({ graph }) => parsePlanGraph(graph).skills.map((skill) => skill.skillId)),
  ]);

  return [
    ...own,
    ...outside.flatMap(({ skillId }) => (skillId && !elsewhere.has(skillId) ? [skillId] : [])),
  ];
}
