import { type PlanGraph, parsePlanGraph } from "./planner/plan-state";

/** A narrow goal's sentence on what each skill settles in its question, by skill id. */
export type GoalConnections = ReadonlyMap<string, string>;

export const NO_CONNECTIONS: GoalConnections = new Map();

export function readGoalConnections(graph: unknown): GoalConnections {
  return new Map(
    parsePlanGraph(graph).skills.flatMap((skill) =>
      skill.goalConnection ? [[skill.skillId, skill.goalConnection] as const] : [],
    ),
  );
}

/**
 * A goal's question never changes, so a skill's sentence holds for as long as the goal keeps the
 * skill: a write from an older copy of the graph (an undo, a proposal, a rebuild) keeps the ones
 * the plan has. A skill new to the graph has none yet, so the plan owes its sentences again.
 */
export function keepGoalConnections({ current, next }: { current: PlanGraph; next: PlanGraph }): {
  graph: PlanGraph;
  owesNew: boolean;
} {
  const connections = readGoalConnections(current);
  const known = new Set(current.skills.map((skill) => skill.skillId));

  return {
    graph: {
      ...next,
      skills: next.skills.map((skill) => {
        const goalConnection = skill.goalConnection ?? connections.get(skill.skillId);
        return goalConnection ? { ...skill, goalConnection } : skill;
      }),
    },
    owesNew: next.skills.some((skill) => !known.has(skill.skillId)),
  };
}

/** A lesson that teaches several of the goal's skills takes the first one's that has a sentence. */
export function findGoalConnection({
  connections,
  skillIds,
}: {
  connections: GoalConnections;
  skillIds: readonly string[];
}): string | null {
  for (const skillId of skillIds) {
    const connection = connections.get(skillId);

    if (connection) {
      return connection;
    }
  }

  return null;
}
