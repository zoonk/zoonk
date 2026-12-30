import { type PathItem } from "./path-item";
import { isAllSkipped } from "./path-stages";
import { listCoveredLessons } from "./stages";
import { findCallUnit, repeatsCall } from "./unit-calls";

type CloserChanges = {
  /** Every lesson it covers is known, so it's known too. */
  knownIds: string[];
  /** Calls now about another unit, the last one still ahead of them. */
  moved: { id: string; unitId: string }[];
  /** Nothing left to ask, or a call that would repeat the one before it. */
  spentIds: string[];
};

function isKnown(lessons: readonly PathItem[]): boolean {
  return (
    lessons.some((row) => row.status === "testedOut") &&
    lessons.every((row) => row.status === "testedOut" || row.status === "skipped")
  );
}

/**
 * What a path's closers become once lessons were skipped or found known, as a rebuilt path would
 * say. One that began stays as it is.
 */
export function listCloserChanges({
  items,
  startedItemIds,
}: {
  items: readonly PathItem[];
  startedItemIds: ReadonlySet<string>;
}): CloserChanges {
  const changes: CloserChanges = { knownIds: [], moved: [], spentIds: [] };
  const cursor: { called: PathItem[]; open: PathItem[] } = { called: [], open: [] };

  for (const { closer, lessons: own } of listCoveredLessons(items)) {
    const { chapterId, id, kind, status } = closer;
    const lessons = [...cursor.open, ...own];
    const isCall = kind === "checkpoint";
    const waits = id !== null && !startedItemIds.has(id) && status === "todo";
    const isRepeat = isCall && repeatsCall({ before: cursor.called, lessons });

    if (waits && (isAllSkipped(lessons) || isRepeat)) {
      changes.spentIds.push(id);
      cursor.open = lessons;
    } else {
      const unitId = isCall && (waits || status === "skipped") ? findCallUnit(lessons) : null;

      if (waits && isKnown(lessons)) {
        changes.knownIds.push(id);
      }

      if (id && unitId && unitId !== chapterId) {
        changes.moved.push({ id, unitId });
      }

      cursor.called = lessons;
      cursor.open = [];
    }
  }

  return changes;
}
