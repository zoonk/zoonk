import { getSkillArea } from "../../plans/planner/graph-areas";
import { type PlanGraph, parsePlanSettings } from "../../plans/planner/plan-state";

export function getSkippedSkillIds({
  graph,
  settings,
}: {
  graph: PlanGraph;
  settings: unknown;
}): Set<string> {
  const skipped = new Set(parsePlanSettings(settings).skippedAreas);

  return new Set(
    graph.skills
      .filter((skill) => skipped.has(getSkillArea({ graph, skill })))
      .map((skill) => skill.skillId),
  );
}

/** Includes plan skills outside the lessons the learner has studied. Excludes areas they removed. */
export function getTestSkillIds({
  graph,
  planSkillIds,
  settings,
}: {
  graph: PlanGraph;
  planSkillIds: readonly string[];
  settings: unknown;
}): string[] {
  const skipped = getSkippedSkillIds({ graph, settings });
  const graphSkillIds = graph.skills.map((skill) => skill.skillId);

  return [...new Set([...planSkillIds, ...graphSkillIds])].filter(
    (skillId) => !skipped.has(skillId),
  );
}
