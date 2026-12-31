import { type GoalKind } from "@zoonk/db";
import { type PlanGraph, type PlanGraphSkill, type PlanSettings } from "./plan-state";

export function getSkillArea(skill: Pick<PlanGraphSkill, "area">): string {
  return skill.area ?? "";
}

export function getAreasOf({
  graph,
  skillIds,
}: {
  graph: PlanGraph;
  skillIds: ReadonlySet<string>;
}): Set<string> {
  return new Set(
    graph.skills.filter((skill) => skillIds.has(skill.skillId)).map((skill) => getSkillArea(skill)),
  );
}

type GraphTopic = { asked?: boolean; outcome?: boolean };

/**
 * An exam's outcome topics are its written test's: the learner writes answers and gets them
 * corrected, and no lesson teaches how to unless they ask for it.
 */
export function isPracticedByWriting({ asked, outcome }: GraphTopic): boolean {
  return outcome === true && !asked;
}

/** The topics lessons teach. */
export function withoutWrittenPractice<Graph extends { skills: GraphTopic[] }>({
  goal,
  graph,
}: {
  goal: { kind: GoalKind };
  graph: Graph;
}): Graph {
  return goal.kind === "exam" && graph.skills.some((skill) => isPracticedByWriting(skill))
    ? { ...graph, skills: graph.skills.filter((skill) => !isPracticedByWriting(skill)) }
    : graph;
}

export function getWrittenTestAreas(graph: PlanGraph): Set<string> {
  const byArea = Map.groupBy(
    graph.skills.filter((skill) => !skill.extra),
    (skill) => getSkillArea(skill),
  );

  return new Set(
    [...byArea]
      .filter(([, skills]) => skills.every((skill) => skill.outcome === true))
      .map(([area]) => area),
  );
}

export function getFoundationSkillIds({
  graph,
  prerequisites,
}: {
  graph: PlanGraph;
  prerequisites: ReadonlyMap<string, readonly string[]>;
}): Set<string> {
  const byArea = Map.groupBy(graph.skills, (skill) => getSkillArea(skill));

  return new Set(
    [...byArea.values()].flatMap((skills) => {
      const rounds = skills.map((skill) => skill.round);
      const first = Math.min(...rounds);
      const builtOn = new Set(skills.flatMap((skill) => prerequisites.get(skill.skillId) ?? []));

      return rounds.some((round) => round > first)
        ? skills
            .filter((skill) => skill.round === first && builtOn.has(skill.skillId))
            .map((skill) => skill.skillId)
        : [];
    }),
  );
}

function getAreaFoundationIds({
  areas,
  graph,
  prerequisites,
}: {
  areas: ReadonlySet<string>;
  graph: PlanGraph;
  prerequisites: ReadonlyMap<string, readonly string[]>;
}): Set<string> {
  if (areas.size === 0) {
    return new Set();
  }

  const foundations = getFoundationSkillIds({ graph, prerequisites });

  return new Set(
    graph.skills
      .filter((skill) => foundations.has(skill.skillId) && areas.has(getSkillArea(skill)))
      .map((skill) => skill.skillId),
  );
}

export function getHarderStartSkillIds({
  graph,
  missedSkillIds = new Set(),
  prerequisites,
  settings,
  strongAreas = new Set(),
}: {
  graph: PlanGraph;
  missedSkillIds?: ReadonlySet<string>;
  prerequisites: ReadonlyMap<string, readonly string[]>;
  settings: Pick<PlanSettings, "difficultyBias" | "pastBasicsAreas">;
  strongAreas?: ReadonlySet<string>;
}): Set<string> {
  const strong = settings.difficultyBias === "harder" ? strongAreas : [];

  const foundations = getAreaFoundationIds({
    areas: new Set([...strong, ...settings.pastBasicsAreas]),
    graph,
    prerequisites,
  });

  return new Set([...foundations].filter((skillId) => !missedSkillIds.has(skillId)));
}

export type PassedOver = { area: string; choice: "pastBasics" | "skip"; skillId: string };

export function listPassedOver({
  graph,
  prerequisites,
  settings,
}: {
  graph: PlanGraph;
  prerequisites: ReadonlyMap<string, readonly string[]>;
  settings: Pick<PlanSettings, "baseChoices" | "pastBasicsAreas">;
}): PassedOver[] {
  const skipped = new Set(
    settings.baseChoices.flatMap((entry) => (entry.choice === "skip" ? [entry.skillId] : [])),
  );

  const past = getAreaFoundationIds({
    areas: new Set(settings.pastBasicsAreas),
    graph,
    prerequisites,
  });

  return graph.skills.flatMap((skill): PassedOver[] => {
    const area = getSkillArea(skill);

    if (skipped.has(skill.skillId)) {
      return [{ area, choice: "skip", skillId: skill.skillId }];
    }

    return past.has(skill.skillId) ? [{ area, choice: "pastBasics", skillId: skill.skillId }] : [];
  });
}
