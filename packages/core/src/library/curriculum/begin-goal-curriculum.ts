import "server-only";
import { db, matching, tables } from "@zoonk/db";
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
    const saved = await tx
      .update(tables.goals)
      .set({ curriculumQuestions })
      .where(
        matching.goals({
          NOT: { curriculumQuestions: { eq: curriculumQuestions } },
          id: inputs.goal.id,
        }),
      );

    return saved.rowCount ? null : unchanged(null);
  });

  // An earlier edit is in this read; a later edit sees the recorded questions and owes a rebuild.
  return loadGoalCurriculumInputs(goalId);
}

export async function readGoalGraphState(
  goalId: string,
): Promise<"building" | "missing" | "saved"> {
  const goal = await db.query.goals.findFirst({
    columns: { kind: true },
    where: { id: goalId },
    with: { plan: { columns: { graph: true } } },
  });

  if (!goal || goal.kind === "explain") {
    return "missing";
  }

  return parsePlanGraph(goal.plan?.graph).skills.length > 0 ? "saved" : "building";
}
