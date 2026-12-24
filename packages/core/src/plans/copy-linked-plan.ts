import "server-only";
import { and, prisma, related } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { toExamOutline } from "../library/curriculum/exam-curriculum-outline";
import { prunePlanNoticeGraph } from "../library/curriculum/prune-plan-notice-graph";
import { ensureGoalExamWords } from "../library/exams/words/ensure-exam-words";
import { loadLearnerBlueprint } from "../library/exams/words/learner-exam";
import { keepPublicGraph, loadLinkedPlan } from "./_utils/linked-plan";
import { createGoalPath } from "./create-goal-plan";
import { joinOptionSkills } from "./path/option-skills";
import { parsePlanGraph } from "./path/plan-state";

async function readLinkedGraph(source: NonNullable<Awaited<ReturnType<typeof loadLinkedPlan>>>) {
  const [graph, blueprint] = await Promise.all([
    keepPublicGraph(joinOptionSkills(parsePlanGraph(source.graph))),
    source.goal.examBlueprint?.visibility === "public"
      ? loadLearnerBlueprint({
          examBlueprintId: source.goal.examBlueprint.id,
          language: source.goal.language,
          wording: "store",
        })
      : null,
  ]);

  if (!blueprint) {
    return graph;
  }

  const { graph: pruned } = await prunePlanNoticeGraph({
    graph,
    subjects: toExamOutline(blueprint).subjects,
  });

  return pruned;
}

export async function loadWordedLinkedPlan(planId: string, userId: string) {
  if (!isUuid(planId)) {
    return null;
  }

  const source = await loadLinkedPlan({ planId });
  const exam = source?.goal.examBlueprint;

  if (!source || source.goal.userId === userId || exam?.visibility !== "public") {
    return source;
  }

  await ensureGoalExamWords({ examBlueprintId: exam.id, language: source.goal.language });
  return loadLinkedPlan({ planId });
}

/**
 * Internal, for the request that made the goal and the preparation it owes. A goal whose plan is
 * already laid out keeps it, and one whose source is gone or in another language is left for its
 * run to write a plan.
 */
export async function copyLinkedPlan(goalId: string): Promise<void> {
  const plan = await prisma.orm.public.Plan.where((row) =>
    and(
      row.goal.some((entry) => entry.sourcePlanId.isNotNull()),
      row.goalId.eq(goalId),
      row.inputsKey.isNull(),
    ),
  )
    .select("id")
    .include("goal", (goal) => goal.select("language", "sourcePlanId", "userId"))
    .first();

  const goal = plan && related(plan.goal);

  const source = goal?.sourcePlanId
    ? await loadWordedLinkedPlan(goal.sourcePlanId, goal.userId)
    : null;

  if (source && source.goal.language === goal?.language) {
    await createGoalPath({
      fromPlanLink: { audience: source.goal.audience },
      goalId,
      graph: await readLinkedGraph(source),
    });
  }
}
