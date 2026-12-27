import { getSkillArea } from "./graph-areas";
import { type PlanGraph, type PlanGraphSkill } from "./plan-state";

function hasTopics(skill: PlanGraphSkill): boolean {
  return (skill.topics ?? []).length > 0;
}

export function findBeyondNoticeSkillIds({
  graph,
  prerequisites,
  scoredAreas,
}: {
  graph: PlanGraph;
  prerequisites?: ReadonlyMap<string, readonly string[]>;
  /** The exam's subjects when its notice says what they count (`getScoredAreas`). */
  scoredAreas?: ReadonlySet<string>;
}): Set<string> {
  const listed = new Set(graph.skills.filter(hasTopics).map((skill) => getSkillArea(skill)));

  // A notice can score a subject it lists no topics for, such as a test's English section.
  const isUnlistedSubject = (area: string) => !listed.has(area) && scoredAreas?.has(area);

  const bases = new Set(prerequisites ? [...prerequisites.values()].flat() : []);

  const isBeyond = (skill: PlanGraphSkill) => {
    if (skill.extra) {
      return true;
    }

    if (
      listed.size === 0 ||
      skill.outcome ||
      hasTopics(skill) ||
      isUnlistedSubject(getSkillArea(skill))
    ) {
      return false;
    }

    const named = listed.has(getSkillArea(skill));
    return skill.topics?.length === 0 || (named ? !skill.outlined : bases.has(skill.skillId));
  };

  return new Set(graph.skills.filter(isBeyond).map((skill) => skill.skillId));
}
