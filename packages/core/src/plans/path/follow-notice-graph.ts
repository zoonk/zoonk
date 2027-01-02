import { isDeepStrictEqual } from "node:util";
import { joinOptionSkills } from "./option-skills";
import { type PlanGraph, type PlanGraphSkill } from "./plan-state";

export function lastNoticeRound(graph: PlanGraph): number {
  return Math.max(
    0,
    ...graph.skills.map((skill) => skill.round),
    ...(graph.optionSkills ?? []).map((skill) => skill.round),
  );
}

function listAsked({ skills }: PlanGraph): PlanGraphSkill[] {
  return skills.filter((skill) => skill.asked);
}

function markAsked(graph: PlanGraph, current: PlanGraph): PlanGraph {
  const asked = new Set(listAsked(current).map((skill) => skill.skillId));

  return {
    ...graph,
    skills: graph.skills.map((skill) =>
      asked.has(skill.skillId) ? { ...skill, asked: true } : skill,
    ),
  };
}

/** A graph built again knows nothing of what the learner asked for by name, which stays theirs. */
export function keepAskedSkills({
  current,
  graph,
}: {
  current: PlanGraph;
  graph: PlanGraph;
}): PlanGraph {
  const built = new Set(graph.skills.map((skill) => skill.skillId));
  const missing = listAsked(current).filter((skill) => !built.has(skill.skillId));
  const marked = markAsked(graph, current);
  return { ...marked, skills: [...marked.skills, ...missing] };
}

export function followNoticeGraph({
  askedExtras = [],
  current,
  droppedIds = new Set<string>(),
  graph,
}: {
  askedExtras?: readonly string[];
  current: PlanGraph;
  droppedIds?: ReadonlySet<string>;
  graph: PlanGraph;
}): PlanGraph {
  const reading = markAsked(joinOptionSkills(graph), current);
  const noticeIds = new Set(reading.skills.map((skill) => skill.skillId));
  const prior = joinOptionSkills(current).skills;

  const skills = [...reading.skills];
  const lastRound = lastNoticeRound(reading);

  prior.forEach((skill, index) => {
    if (skill.extra || noticeIds.has(skill.skillId) || droppedIds.has(skill.skillId)) {
      return;
    }

    const next = prior.slice(index + 1).find((later) => noticeIds.has(later.skillId));
    const at = next ? skills.findIndex((item) => item.skillId === next.skillId) : -1;
    const kept = { ...skill, round: Math.min(skill.round, lastRound) };

    if (at === -1) {
      skills.push(kept);
    } else {
      skills.splice(at, 0, kept);
    }
  });

  const asked = new Set(askedExtras);
  const priorExtras = current.extraSkills;
  const readingExtras = new Set(reading.extraSkills?.map((skill) => skill.skillId));

  const extraSkills = reading.extraSkills
    ? [
        ...reading.extraSkills,
        ...(priorExtras ?? []).filter(
          (skill) => asked.has(skill.skillId) && !readingExtras.has(skill.skillId),
        ),
      ]
    : priorExtras;

  return { ...reading, ...(extraSkills && { extraSkills }), skills };
}

export function placeFromSharedNotice(
  graph: PlanGraph,
  sharedSkills: readonly PlanGraphSkill[],
): PlanGraph {
  const placements = new Map(
    sharedSkills
      .filter((skill) => !skill.extra && skill.topics !== undefined)
      .map((skill) => [skill.skillId, skill]),
  );

  let changed = false;

  const place = <Skill extends PlanGraphSkill>(skill: Skill): Skill => {
    const shared = placements.get(skill.skillId);

    if (
      !shared ||
      skill.extra ||
      (skill.area === shared.area &&
        skill.name === shared.name &&
        isDeepStrictEqual(skill.topics, shared.topics) &&
        (!shared.outcome || skill.outcome))
    ) {
      return skill;
    }

    changed = true;

    // The shared graph names the skill too, so a staff fix of a name reaches the plan's lessons.
    return {
      ...skill,
      area: shared.area,
      name: shared.name,
      topics: shared.topics,
      ...(shared.outcome && { outcome: true }),
    };
  };

  const skills = graph.skills.map(place);
  const options = graph.optionSkills?.map(place);

  return changed ? { ...graph, ...(options && { optionSkills: options }), skills } : graph;
}
