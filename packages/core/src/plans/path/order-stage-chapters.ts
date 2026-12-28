import { isWorkFinished } from "../_utils/work-progress";
import { type ChapterLesson, type ChapterOrder, chapterKey, chapterTurns } from "./chapter-turns";
import { lessonBlocks } from "./lesson-blocks";
import { listBuiltOnSkills } from "./skill-order";

type Prerequisites = ReadonlyMap<string, readonly string[]>;

function cycleRun<Item extends ChapterLesson>({
  pending,
  needs,
  group,
}: {
  pending: ReadonlyMap<string, Item[]>;
  needs: (item: Item) => Item[];
  group: (item: Item) => string;
}) {
  const blocked = new Map(
    [...pending].map(([key, items]) => [
      key,
      items.flatMap((item) => needs(item)).map((item) => group(item)),
    ]),
  );

  // A smallest closed group can only contain a cycle, never a chapter waiting on that cycle.
  const closures = [...pending.keys()].map((key) =>
    listBuiltOnSkills({ prerequisites: blocked, skillIds: [key] }).add(key),
  );

  const cycle = closures.reduce((best, other) => (other.size < best.size ? other : best));

  for (const [key, items] of pending) {
    if (cycle.has(key)) {
      const end = items.findIndex((item) => needs(item).length > 0);

      if (end > 0) {
        return items.slice(0, end);
      }
    }
  }

  throw new Error("Chapter order conflicts with lesson prerequisites");
}

type OrderInput<Item> = {
  items: readonly Item[];
  /** Lessons where the learner already is, by key: they wait for no other lesson. */
  placed?: ReadonlySet<string>;
  prerequisites: Prerequisites;
  studiedSkillIds?: ReadonlySet<string>;
};

/**
 * What a lesson comes after, in the path's order: the lessons of the topics it builds on. A chapter
 * never waits for another one on a topic it teaches itself. One the learner has begun doesn't wait
 * for the rest of a topic they have studied either, nor for lessons nobody has written yet unless
 * the topic has none.
 */
function listNeeds<Item extends ChapterLesson>({
  items,
  placed,
  prerequisites,
  studiedSkillIds,
}: OrderInput<Item>) {
  const bySkill = Map.groupBy(items, (item) => item.skillId);
  const places = new Map([...bySkill.keys()].map((id, index) => [id, index]));
  const placeOf = (id: string) => places.get(id) ?? Infinity;
  const chapters = Map.groupBy(items, (item) => chapterKey(item));

  const taught = new Map(
    [...chapters].map(([key, lessons]) => [key, new Set(lessons.map((item) => item.skillId))]),
  );

  const begun = new Set(
    items.flatMap((item) => (isWorkFinished(item.status) ? [chapterKey(item)] : [])),
  );

  const written = new Set(items.flatMap((item) => (item.lessons === null ? item.skillId : [])));
  const isRest = ({ lessons, skillId }: Item) => lessons !== null && written.has(skillId);

  return (item: Item): Item[] => {
    const chapter = chapterKey(item);

    if (placed?.has(item.key)) {
      return [];
    }

    const topics = prerequisites.get(item.skillId ?? "") ?? [];

    return topics
      .toSorted((a, b) => placeOf(a) - placeOf(b))
      .flatMap((id) => {
        const lessons = bySkill.get(id) ?? [];

        if (taught.get(chapter)?.has(id)) {
          return lessons.filter((other) => chapterKey(other) === chapter);
        }

        if (!begun.has(chapter)) {
          return lessons;
        }

        return studiedSkillIds?.has(id) ? [] : lessons.filter((other) => !isRest(other));
      });
  };
}

function prerequisitesFirst<Item extends ChapterLesson>(input: OrderInput<Item>) {
  const needs = listNeeds(input);
  const ordered = new Set<Item>();

  function place(item: Item) {
    if (ordered.has(item)) {
      return;
    }

    for (const before of needs(item)) {
      place(before);
    }

    ordered.add(item);
  }

  for (const item of input.items) {
    place(item);
  }

  return [...ordered];
}

export function orderGroups<Item extends ChapterLesson>({
  group,
  opening = [],
  order,
  visit = (chapter) => chapter,
  ...input
}: OrderInput<Item> & {
  group: (item: Item) => string;
  opening?: readonly string[];
  order: ChapterOrder;
  /** How much of a chapter one turn takes: all of it by default. */
  visit?: (chapter: Item[]) => Item[];
}): Item[] {
  const pending = Map.groupBy(prerequisitesFirst(input), (item: Item) => group(item));

  const placed = new Set<Item>();
  const opened = new Set<string>();
  const takeTurn = chapterTurns(order);
  const needsOf = listNeeds(input);

  const required = new Map(
    input.items.map((item) => [
      item,
      needsOf(item).filter((other) => group(other) !== group(item)),
    ]),
  );

  const needs = (item: Item) => (required.get(item) ?? []).filter((other) => !placed.has(other));
  const ready = (item: Item) => required.get(item)?.every((other) => placed.has(other));
  const isOpen = (chapter: readonly Item[]) => chapter.every((item) => ready(item));

  function findOpener(chapter: readonly Item[], seen = new Set<string>()): Item[] | undefined {
    for (const key of new Set(chapter.flatMap((item) => needs(item)).map((item) => group(item)))) {
      const before = seen.has(key) ? undefined : pending.get(key);
      seen.add(key);

      const opener = before && (isOpen(before) ? before : findOpener(before, seen));

      if (opener) {
        return opener;
      }
    }

    return undefined;
  }

  while (pending.size > 0) {
    const chapters = [...pending.values()].map((chapter) => visit(chapter));
    const whole = chapters.filter((chapter) => isOpen(chapter));
    const open = new Set(whole.flatMap(([first]) => (first ? [chapterKey(first)] : [])));

    const run =
      whole.length > 0
        ? takeTurn({
            findOpener,
            preferred: opening.find((key) => open.has(key) && !opened.has(key)),
            ready: whole,
            waiting: chapters.filter((chapter) => !whole.includes(chapter)),
          })
        : cycleRun({ group, needs, pending });

    const first = run?.[0];

    if (!first || !run) {
      throw new Error("Expected a chapter to teach");
    }

    const key = group(first);
    const chapter = pending.get(key);

    if (chapter && chapter.length > run.length) {
      pending.set(key, chapter.slice(run.length));
    } else {
      pending.delete(key);
    }

    opened.add(chapterKey(first));

    for (const item of run) {
      placed.add(item);
    }
  }

  return [...placed];
}

function firstBlock<Item extends ChapterLesson>(chapter: Item[]): Item[] {
  return chapter.slice(0, lessonBlocks(chapter)[0]?.length);
}

/** Subjects take turns by block, not by chapter: a chapter can fill a learner's whole first day. */
function orderMixedBlocks<Item extends ChapterLesson>({
  items,
  ...input
}: OrderInput<Item> & {
  opening: readonly string[];
  order: Extract<ChapterOrder, { kind: "mixed" }>;
}): Item[] {
  const chapters = [...Map.groupBy(items, (item) => chapterKey(item)).values()];

  return orderGroups({
    ...input,
    group: (item) => chapterKey(item),
    items: chapters.flatMap((chapter) => lessonBlocks(chapter).flat()),
    visit: firstBlock,
  });
}

export function orderStageChapters<Item extends ChapterLesson>({
  items,
  opening = [],
  order,
  ...input
}: OrderInput<Item> & {
  opening?: readonly { key: string; round: number }[];
  order: ChapterOrder;
}): Item[] {
  if (order.kind === "mixed") {
    const keys = opening.map(({ key }) => key);
    const path = orderMixedBlocks({ ...input, items, opening: keys, order });
    return prerequisitesFirst({ ...input, items: path });
  }

  const rounds = Map.groupBy(items, (item) => item.round);

  const path = [...rounds]
    .toSorted(([a], [b]) => a - b)
    .flatMap(([round, lessons]) =>
      orderGroups({
        ...input,
        group: (item) => `${item.courseLevel ?? ""}:${chapterKey(item)}`,
        items: lessons,
        opening: opening.flatMap((chapter) => (chapter.round === round ? [chapter.key] : [])),
        order,
      }),
    );

  return prerequisitesFirst({ ...input, items: path });
}
