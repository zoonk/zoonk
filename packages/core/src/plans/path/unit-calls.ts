import { type ContextPlanItem } from "../_utils/plan-context";
import { type PlanOperation } from "../plan-contract";
import { readPathItem } from "./build-path";
import { type PathItem } from "./path-item";
import { listPathStages } from "./path-stages";

type Row = Parameters<typeof listPathStages>[0][number] & Pick<PathItem, "id">;

/** The calls behind lessons already over: what the path asks for before its next chapter. */
function listOwedCalls<Item extends Row>(items: readonly Item[]): Item[] {
  return listPathStages(items).flatMap(({ blocks }) =>
    blocks.flatMap(({ closer, lessons }) =>
      closer?.kind === "checkpoint" &&
      closer.status === "todo" &&
      lessons.every((lesson) => lesson.status !== "todo")
        ? [closer]
        : [],
    ),
  );
}

/** A learner who asks for a chapter next passes over the call they owe, still free to start. */
export function passOwedCalls({
  items,
  operations,
}: {
  items: readonly ContextPlanItem[];
  operations: readonly PlanOperation[];
}): ContextPlanItem[] {
  const asksNext = operations.some(
    (operation) =>
      operation.kind === "moveChapters" && operation.moves.some((move) => move.to === "next"),
  );

  const owed = asksNext ? listOwedCalls(items.flatMap((item) => readPathItem(item) ?? [])) : [];
  const passed = new Set(owed.map((call) => call.id));

  return items.map((item) =>
    passed.has(item.id) ? { ...item, status: "skipped" as const } : item,
  );
}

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

  const passedIds = listOwedCalls(items).flatMap((call) =>
    call.id && left.has(call) ? [call.id] : [],
  );

  return { items: items.filter((item) => !left.has(item)), passedIds };
}
