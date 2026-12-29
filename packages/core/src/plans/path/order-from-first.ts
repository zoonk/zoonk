import { isWorkFinished } from "../_utils/work-progress";
import { type ChapterLesson, type ChapterOrder, chapterKey } from "./chapter-turns";
import { type SavedStop, listOpeningChapters } from "./opening-chapters";
import { orderStageChapters } from "./order-stage-chapters";

type OrderInput<Item> = {
  /** The goal's lesson 1 while it opens the path. */
  first: Item | undefined;
  items: readonly Item[];
  order: ChapterOrder;
  prerequisites: ReadonlyMap<string, readonly string[]>;
  saved: { fixed: ReadonlySet<number>; stops: readonly SavedStop[] };
  studiedSkillIds?: ReadonlySet<string>;
};

function listOpening<Item extends ChapterLesson>({
  first,
  items,
  order,
  saved: { fixed, stops },
}: Pick<OrderInput<Item>, "first" | "items" | "order" | "saved">) {
  if (first) {
    return [{ key: chapterKey(first), round: first.round }];
  }

  // Turns between subjects come out the same however far the learner is; following the chapters
  // they began would change whose turn is next.
  return order.kind === "mixed" ? [] : listOpeningChapters({ items, kept: fixed, saved: stops });
}

function orderChapters<Item extends ChapterLesson>({
  first,
  items,
  order,
  prerequisites,
  saved,
  studiedSkillIds,
}: OrderInput<Item>): Item[] {
  const opening = listOpening({ first, items, order, saved });
  const rest = items.filter((item) => item !== first);
  const input = { opening, order, prerequisites, studiedSkillIds };

  if (!first) {
    return orderStageChapters({ ...input, items });
  }

  if (order.kind !== "mixed") {
    return [first, ...orderStageChapters({ ...input, items: rest })];
  }

  // It counts in its subject's first block, so the next subject comes right after that block.
  const path = orderStageChapters({
    ...input,
    items: [first, ...rest],
    placed: new Set([first.key]),
  });

  return [first, ...path.filter((item) => item !== first)];
}

/**
 * The chapters nobody has begun, whole and in course order, among the places they hold: a topic two
 * chapters teach would otherwise bring them together, or leave the later one for the level's end.
 * What the course has no place for, such as an easier chapter brought back, stays where it is.
 */
function followCourse<Item extends ChapterLesson>({
  items,
  first,
  places,
  saved,
}: {
  items: Item[];
  first: Item | undefined;
  places: ReadonlyMap<string, number>;
  saved: readonly SavedStop[];
}): Item[] {
  const begun = new Set([
    ...items.flatMap((item) =>
      item === first || isWorkFinished(item.status) ? [chapterKey(item)] : [],
    ),
    ...saved.flatMap((stop) =>
      "firstLessonKey" in stop || !stop.started ? [] : [chapterKey(stop)],
    ),
  ]);

  const placeOf = (item: Item) => places.get(item.key) ?? 0;
  const moves = (item: Item) => places.has(item.key) && !begun.has(chapterKey(item));

  const chapters = [
    ...Map.groupBy(
      items.filter((item) => moves(item)).toSorted((a, b) => placeOf(a) - placeOf(b)),
      (item) => chapterKey(item),
    ).values(),
  ].values();

  const seen = new Set<string>();

  return items.flatMap((item) => {
    if (!moves(item)) {
      return [item];
    }

    const key = chapterKey(item);

    if (seen.has(key)) {
      return [];
    }

    seen.add(key);
    return chapters.next().value ?? [];
  });
}

/** A path's lessons in the order to study them, before any chapter the learner moved. */
export function orderFromFirst<Item extends ChapterLesson>({
  coursePlaces,
  ...input
}: OrderInput<Item> & {
  /** By lesson key, its place in the course, for a path that follows it. */
  coursePlaces?: ReadonlyMap<string, number>;
}): Item[] {
  const items = orderChapters(input);

  return coursePlaces
    ? followCourse({ first: input.first, items, places: coursePlaces, saved: input.saved.stops })
    : items;
}
