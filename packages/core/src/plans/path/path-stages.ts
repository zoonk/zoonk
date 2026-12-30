import { type PlanItemStatus } from "@zoonk/db";
import { type PathCloser } from "../path-stage-contract";
import { type CloserKind, type PathItem } from "./path-item";
import { LEARN_KINDS } from "./plan-item-rules";

export function isPathLesson(item: Pick<PathItem, "kind" | "status">): boolean {
  return LEARN_KINDS.has(item.kind) && item.status !== "skipped";
}

/** The first thing left to do on a path: what Learn, All stages and Continue all name. */
export function findNextItem<Item extends Pick<PathItem, "status">>(
  items: readonly Item[],
): Item | undefined {
  return items.find((item) => item.status === "todo");
}

/** With every lesson it covers skipped, a stop that closes them has nothing to ask about. */
export function isAllSkipped(lessons: readonly Pick<PathItem, "status">[]): boolean {
  return lessons.every((lesson) => lesson.status === "skipped");
}

/** A plan keeps at least one lesson, so its only one left can't be skipped. */
export function isOnlyPathLesson({
  item,
  items,
}: {
  item: Pick<PathItem, "key" | "kind" | "status">;
  items: readonly Pick<PathItem, "key" | "kind" | "status">[];
}): boolean {
  return isPathLesson(item) && items.every((row) => !isPathLesson(row) || row.key === item.key);
}

/** A goal is finished once nothing on its path is left to do, won or not. */
export function isPathFinished(items: readonly Pick<PathItem, "kind" | "status">[]): boolean {
  return items.some((item) => isPathLesson(item)) && !findNextItem(items);
}

/** One a test made needless counts as done. */
export const CLOSER_STATES = {
  done: "done",
  skipped: "skipped",
  testedOut: "done",
  todo: "todo",
} as const satisfies Record<PlanItemStatus, PathCloser["state"]>;

const CLOSER_VIEWS: Record<CloserKind, PathCloser["kind"]> = {
  boss: "trickster",
  checkpoint: "call",
  practice: "practice",
};

export function getCloserKind(kind: CloserKind): PathCloser["kind"] {
  return CLOSER_VIEWS[kind];
}

export function toCloserView(
  item: Pick<PathItem, "id" | "key" | "status"> & { kind: CloserKind },
): PathCloser {
  return {
    kind: getCloserKind(item.kind),
    planItemId: item.id,
    state: CLOSER_STATES[item.status],
    stopKey: item.key,
  };
}
