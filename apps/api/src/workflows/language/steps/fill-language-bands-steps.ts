import {
  type GraphBandsFill,
  fillLanguageGraphBands,
} from "@zoonk/core/language/aims/fill-graph-bands";
import { toGoalPlanGraph } from "@zoonk/core/library/curriculum/goal-plan-graph";
import { type GoalSkillGraph } from "@zoonk/core/library/curriculum/save-goal-skills";

export async function fillLanguageGraphBandsStep({
  courseIdsByKey,
  goalId,
  graph,
  idsByKey,
}: {
  courseIdsByKey: Record<string, string>;
  goalId: string;
  graph: GoalSkillGraph;
  idsByKey: Record<string, string>;
}): Promise<GraphBandsFill> {
  "use step";

  return fillLanguageGraphBands({
    goalId,
    source: toGoalPlanGraph({ courseIdsByKey, graph, idsByKey }),
  });
}
