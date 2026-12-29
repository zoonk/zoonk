import { type PathItem } from "./path-item";
import { listStageGroups, listStages } from "./stages";

type Row = Pick<PathItem, "id" | "kind" | "lessons" | "stageId" | "status">;

/**
 * Only a learner who has calls is offered the ones a language's path stops at: for anyone else they're
 * off the path, except one under way. `passedIds` are the calls behind lessons already over, which the
 * next stop to finish saves as skipped, so calls that come later never send the learner back to them.
 */
export function leaveOutCalls<Item extends Row>({
  calls,
  items,
  startedItemIds,
}: {
  calls: boolean;
  items: readonly Item[];
  startedItemIds: ReadonlySet<string>;
}): { items: Item[]; passedIds: string[] } {
  if (calls) {
    return { items: [...items], passedIds: [] };
  }

  const left = new Set(
    items.filter(
      ({ id, kind, status }) =>
        kind === "checkpoint" &&
        (status === "todo" || status === "skipped") &&
        !(id && startedItemIds.has(id)),
    ),
  );

  const passedIds = listStageGroups(listStages(items)).flatMap(({ closer, stages }) =>
    closer?.id &&
    left.has(closer) &&
    closer.status === "todo" &&
    stages.every(({ lessons }) => lessons.every((lesson) => lesson.status !== "todo"))
      ? [closer.id]
      : [],
  );

  return { items: items.filter((item) => !left.has(item)), passedIds };
}
