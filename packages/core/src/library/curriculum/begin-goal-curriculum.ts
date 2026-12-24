import "server-only";
import { prisma } from "@zoonk/db";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { parsePlanGraph } from "../../plans/path/plan-state";
import { type CurriculumScope } from "./curriculum-scope";
import { type GoalCurriculumInputs, loadGoalCurriculumInputs } from "./goal-curriculum-inputs";
import { getGraphQuestions } from "./shared-graph-prompt";

/** Internal workflow bridge: the goal comes from its authorized run. */
export async function beginGoalCurriculum({
  goalId,
  scope,
}: {
  goalId: string;
  scope: Pick<CurriculumScope, "ownerId">;
}): Promise<GoalCurriculumInputs | null> {
  const inputs = await loadGoalCurriculumInputs(goalId);

  if (!inputs) {
    return null;
  }

  const curriculumQuestions = getGraphQuestions({ inputs, scope });

  await writeLearnerChange({ userId: inputs.goal.userId }, async (tx) => {
    const saved = await tx.orm.public.Goal.where({ id: inputs.goal.id })
      .where((goal) => goal.curriculumQuestions.neq(curriculumQuestions))
      .updateAndCount({ curriculumQuestions });

    return saved > 0 ? null : unchanged(null);
  });

  // An earlier edit is in this read; a later edit sees the recorded questions and owes a rebuild.
  return loadGoalCurriculumInputs(goalId);
}

export async function readGoalGraphState(
  goalId: string,
): Promise<"building" | "missing" | "saved"> {
  const goal = await prisma.orm.public.Goal.where({ id: goalId })
    .select("kind")
    .include("plan", (plan) => plan.select("graph"))
    .first();

  if (!goal || goal.kind === "explain") {
    return "missing";
  }

  return parsePlanGraph(goal.plan?.graph).skills.length > 0 ? "saved" : "building";
}
