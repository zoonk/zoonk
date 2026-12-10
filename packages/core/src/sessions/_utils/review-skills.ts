import { getSkillArea } from "../../plans/path/graph-areas";
import { type PlanGraph, parsePlanSettings } from "../../plans/path/plan-state";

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

/** Every topic of the plan, the ones it passed over included, but none in an area the learner removed. */
export function getPlanSkillIds({ graph, settings }: { graph: PlanGraph; settings: unknown }) {
  const skipped = getSkippedSkillIds({ graph, settings });
  return graph.skills.map((skill) => skill.skillId).filter((skillId) => !skipped.has(skillId));
}
