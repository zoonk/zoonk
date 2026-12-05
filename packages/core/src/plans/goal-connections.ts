import { parsePlanGraph } from "./planner/plan-state";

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
