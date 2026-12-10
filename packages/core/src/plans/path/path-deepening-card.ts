import { type DeepenCard } from "../deepen-card-contract";
import { type PlanOperation } from "../plan-contract";
import { type BuiltPath } from "./build-path";
import { getSkillArea } from "./graph-areas";

export function readDeepeningCard({
  built,
  operations,
}: {
  built: Pick<BuiltPath, "graph" | "items">;
  operations: readonly PlanOperation[];
}): DeepenCard | undefined {
  const operation = operations.find((candidate) => candidate.kind === "deepenTopic");

  if (!operation) {
    return undefined;
  }

  const { graph, items } = built;
  const lessons = new Map(items.map(({ lessonId, title }) => [lessonId, title]));
  const anchor = lessons.get(operation.anchorLessonId);

  const picked = operation.lessonIds.flatMap((id) => {
    const title = lessons.get(id);
    return title ? [{ kind: "ready" as const, title }] : [];
  });

  const skill = graph.skills.find(({ skillId }) => skillId === operation.skillId);

  return {
    donors: [],
    incoming: [
      ...(operation.redo && anchor ? [{ kind: "redo" as const, title: anchor }] : []),
      ...picked,
      ...(operation.write > 0 ? [{ kind: "new" as const, title: null }] : []),
    ],
    keptArea: skill ? getSkillArea({ graph, skill }) : null,
    topic: operation.objective,
  };
}
