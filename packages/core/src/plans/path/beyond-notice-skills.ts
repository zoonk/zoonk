import { getSkillArea } from "./graph-areas";
import { type PlanGraph, type PlanGraphSkill } from "./plan-state";

function hasTopics(skill: PlanGraphSkill): boolean {
  return (skill.topics ?? []).length > 0;
}

export function findBeyondNoticeSkillIds({
  graph,
  prerequisites,
}: {
  graph: PlanGraph;
  prerequisites?: ReadonlyMap<string, readonly string[]>;
}): Set<string> {
  const listed = new Set(
    graph.skills.filter(hasTopics).map((skill) => getSkillArea({ graph, skill })),
  );

  const bases = new Set(prerequisites ? [...prerequisites.values()].flat() : []);

  const isBeyond = (skill: PlanGraphSkill) => {
    if (skill.extra) {
      return true;
    }

    if (listed.size === 0 || skill.outcome || hasTopics(skill)) {
      return false;
    }

    const named = listed.has(getSkillArea({ graph, skill }));
    return skill.topics?.length === 0 || (named ? !skill.outlined : bases.has(skill.skillId));
  };

  return new Set(graph.skills.filter(isBeyond).map((skill) => skill.skillId));
}
