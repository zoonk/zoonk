import { type ExamOutline, findUncoveredTopics } from "@zoonk/ai/tasks/curriculum/exam-outline";
import { type PlannedSkillGraph } from "./goal-plan-graph";
import { hasUnplacedAreas } from "./settle-notice-areas";

export function needsCoverageCheck({
  graph,
  outline,
  references,
}: {
  graph: PlannedSkillGraph;
  outline?: ExamOutline;
  references: readonly unknown[];
}): boolean {
  return (
    references.length > 0 ||
    (outline !== undefined &&
      (hasUnplacedAreas(outline, graph.skills) ||
        findUncoveredTopics({ outline, skills: graph.skills }).length > 0))
  );
}
