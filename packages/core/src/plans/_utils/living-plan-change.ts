import "server-only";
import { type PlanGraph } from "../path/plan-state";

type AreaTopics = { area: string; topics: string[] };

export function listChangeTopics({
  graph,
  skillIds,
}: {
  graph: PlanGraph;
  skillIds: ReadonlySet<string>;
}): AreaTopics[] {
  const byArea = Map.groupBy(
    graph.skills.filter((skill) => skillIds.has(skill.skillId)),
    (skill) => skill.area ?? "",
  );

  return [...byArea].map(([area, skills]) => ({
    area,
    topics: [...new Set(skills.map((skill) => skill.topics?.[0] ?? skill.name))],
  }));
}
