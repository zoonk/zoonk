import "server-only";
import { type PlanGraph } from "../path/plan-state";

/** In the order a learner reads them: each area's topics together. */
export function listChangeTopics({
  graph,
  skillIds,
}: {
  graph: PlanGraph;
  skillIds: ReadonlySet<string>;
}): string[] {
  const byArea = Map.groupBy(
    graph.skills.filter((skill) => skillIds.has(skill.skillId)),
    (skill) => skill.area ?? "",
  );

  const skills = [...byArea.values()].flat();
  return [...new Set(skills.map((skill) => skill.topics?.[0] ?? skill.name))];
}
