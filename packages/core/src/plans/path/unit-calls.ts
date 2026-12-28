import { type PathItem } from "./path-item";
import { listPathStages } from "./path-stages";

type Row = Parameters<typeof listPathStages>[0][number] & Pick<PathItem, "id">;

/**
 * A unit ends in its call, which only a learner who has calls is offered: for anyone else it's off
 * the path, unless one is under way. `passedIds` are the calls behind lessons already over, which the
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

  const passedIds = listPathStages(items).flatMap(({ blocks }) =>
    blocks.flatMap(({ closer, lessons }) =>
      closer?.id &&
      left.has(closer) &&
      closer.status === "todo" &&
      lessons.every((lesson) => lesson.status !== "todo")
        ? [closer.id]
        : [],
    ),
  );

  return { items: items.filter((item) => !left.has(item)), passedIds };
}
