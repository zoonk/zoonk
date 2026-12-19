import "server-only";
import { prisma } from "@zoonk/db";
import {
  type GoalPlan,
  getMistakeSkillIds,
  loadGoalPlan,
} from "../learner/_utils/goal-skill-graph";
import { visibleMistakeWhere } from "./_utils/visible-mistake";

function listPlannedSkillIds(plan: GoalPlan): string[] {
  return plan.skills.flatMap((skill) => skill.memberSkillIds);
}

/**
 * A goal's notebook holds the mistakes on its skills, and the ones on no goal of the learner's: a
 * miss in a lesson outside every plan is saved too, and has no other notebook to show in. GETs
 * read it through `readNotebookSkillIds`.
 */
export async function loadNotebookSkillIds({
  goalId,
  readPlan = (id) => loadGoalPlan(id),
  userId,
}: {
  goalId: string;
  readPlan?: (goalId: string) => Promise<GoalPlan>;
  userId: string;
}): Promise<string[]> {
  const plan = await readPlan(goalId);
  const own = getMistakeSkillIds(plan.skills);

  const outside = await prisma.mistake.findMany({
    distinct: ["skillId"],
    select: { skillId: true },
    where: { ...visibleMistakeWhere, skillId: { notIn: listPlannedSkillIds(plan) }, userId },
  });

  if (outside.length === 0) {
    return own;
  }

  const goals = await prisma.goal.findMany({
    select: { id: true },
    where: { id: { not: goalId }, userId },
  });

  const plans = await Promise.all(goals.map((goal) => readPlan(goal.id)));
  const elsewhere = new Set(plans.flatMap((other) => listPlannedSkillIds(other)));

  return [
    ...own,
    ...outside.flatMap(({ skillId }) => (skillId && !elsewhere.has(skillId) ? [skillId] : [])),
  ];
}
