import { type PathItem } from "./path-item";
import { isAllSkipped } from "./path-stages";
import { listStageGroups, listStages } from "./stages";

type UnitLesson = Pick<PathItem, "chapterId" | "status">;

/** The unit a call is about: the last one the learner still sees before it. */
export function findCallUnit(lessons: readonly UnitLesson[]): string | null {
  return lessons.findLast((lesson) => lesson.status !== "skipped")?.chapterId ?? null;
}

/**
 * Whether the learner is still in the unit of the call after `before` once they're past `lessons`,
 * so a call there would be the same conversation again.
 */
export function repeatsCall({
  before,
  lessons,
}: {
  before: readonly UnitLesson[];
  lessons: readonly UnitLesson[];
}): boolean {
  const unit = findCallUnit(before);
  return unit !== null && isAllSkipped(lessons.filter((lesson) => lesson.chapterId !== unit));
}

type Row = Pick<PathItem, "id" | "kind" | "lessons" | "stageId" | "status">;

/** The calls behind lessons already over: what the path asks for before its next lesson. */
export function listOwedCalls<Item extends Row>(items: readonly Item[]): Item[] {
  return listStageGroups(listStages(items)).flatMap(({ closer, stages }) =>
    closer?.kind === "checkpoint" &&
    closer.status === "todo" &&
    stages.every(({ lessons }) => lessons.every((lesson) => lesson.status !== "todo"))
      ? [closer]
      : [],
  );
}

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

  const passedIds = listOwedCalls(items).flatMap((call) =>
    call.id && left.has(call) ? [call.id] : [],
  );

  return { items: items.filter((item) => !left.has(item)), passedIds };
}
