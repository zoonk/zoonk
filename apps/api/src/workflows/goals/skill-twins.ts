import { type CurriculumScope } from "@zoonk/core/library/curriculum/curriculum-scope";
import { type GoalSkillGraph } from "@zoonk/core/library/curriculum/save-goal-skills";
import { settle } from "../_shared/workflow-report";
import { type GoalRunContext } from "./goal-run-context";
import {
  findSkillTwinStep,
  listTwinQuestionsStep,
  mergeSkillTwinsStep,
} from "./steps/skill-twins-steps";

/** A check that fails every retry keeps its skill apart: a repeated skill never costs the plan. */
export async function mergeSkillTwins({
  context,
  graph,
  newKeys,
  scope,
}: {
  context: GoalRunContext;
  graph: GoalSkillGraph;
  newKeys?: string[];
  scope: CurriculumScope;
}): Promise<GoalSkillGraph> {
  const questions = await listTwinQuestionsStep({ graph, newKeys, scope });

  const checks = await settle(
    "skillTwins",
    questions.map((question) => findSkillTwinStep({ ...context, question, scope })),
  );

  const twins = checks.flatMap((check) =>
    check.status === "fulfilled" && check.value ? [check.value] : [],
  );

  return twins.length > 0 ? mergeSkillTwinsStep({ graph, twins }) : graph;
}
