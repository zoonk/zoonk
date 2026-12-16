import { type ChapterLesson, type ChapterOrder, chapterKey, chapterTurns } from "./chapter-turns";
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

function prerequisitesFirst<Item extends ChapterLesson>({
  items,
  prerequisites,
}: {
  items: readonly Item[];
  prerequisites: Prerequisites;
}) {
  const lessons = Map.groupBy(items, (item) => item.skillId);
  const ordered = new Set<Item>();

  function place(item: Item) {
    if (ordered.has(item)) {
      return;
    }

    for (const id of prerequisites.get(item.skillId ?? "") ?? []) {
      for (const before of lessons.get(id) ?? []) {
        place(before);
      }
    }

    ordered.add(item);
  }

  for (const item of items) {
    place(item);
  }

  return [...ordered];
}

export function orderGroups<Item extends ChapterLesson>({
  items,
  prerequisites,
  order,
  inHand,
  group,
}: {
  items: readonly Item[];
  prerequisites: Prerequisites;
  order: ChapterOrder;
  inHand?: string | null;
  group: (item: Item) => string;
}): Item[] {
  const pending = Map.groupBy(prerequisitesFirst({ items, prerequisites }), (item: Item) =>
    group(item),
  );

  const preferred = inHand && items.find((item) => chapterKey(item) === inHand);
  const bySkill = Map.groupBy(items, (item) => item.skillId);
  const placed = new Set<Item>();
  const takeTurn = chapterTurns(order);
  const required = new Map<Item, Item[]>();

  for (const item of items) {
    const before = (prerequisites.get(item.skillId ?? "") ?? []).flatMap(
      (id) => bySkill.get(id) ?? [],
    );

    required.set(
      item,
      before.filter((other) => group(other) !== group(item)),
    );
  }

  const needs = (item: Item) => (required.get(item) ?? []).filter((other) => !placed.has(other));
  const ready = (item: Item) => required.get(item)?.every((other) => placed.has(other));

  while (pending.size > 0) {
    const whole = [...pending.values()].filter((chapter) => chapter.every((item) => ready(item)));

    const run =
      whole.length > 0
        ? takeTurn({ preferred: preferred && !placed.has(preferred) ? inHand : null, ready: whole })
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

    for (const item of run) {
      placed.add(item);
    }
  }

  return [...placed];
}

export function orderStageChapters<Item extends ChapterLesson>({
  items,
  prerequisites,
  order,
  inHand,
}: {
  items: readonly Item[];
  prerequisites: Prerequisites;
  order: ChapterOrder;
  inHand?: { key: string; round: number } | null;
}): Item[] {
  const rounds = Map.groupBy(items, (item) => item.round);

  const path = [...rounds]
    .toSorted(([a], [b]) => a - b)
    .flatMap(([round, lessons]) =>
      orderGroups({
        group: (item) => `${item.courseLevel ?? ""}:${chapterKey(item)}`,
        inHand: inHand?.round === round ? inHand.key : null,
        items: lessons,
        order,
        prerequisites,
      }),
    );

  return prerequisitesFirst({ items: path, prerequisites });
}
