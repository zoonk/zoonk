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

/** Includes plan skills outside the lessons the learner has studied. Excludes areas they removed. */
