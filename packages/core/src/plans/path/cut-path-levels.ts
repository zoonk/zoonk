import { countLessonProgress } from "../_utils/work-progress";
import { type SavedStop, findChapterInHand } from "./chapter-in-hand";
import { type ChapterLesson, type ChapterOrder, chapterKey } from "./chapter-turns";
import { orderStageChapters } from "./order-stage-chapters";

const MIN_LEVEL_LESSONS = 6;
const TARGET_LEVEL_LESSONS = 12;
const MAX_LEVEL_LESSONS = 16;

function chapterSpans<Item extends ChapterLesson>({
  items,
  group,
}: {
  items: readonly Item[];
  group: (item: Item) => string;
}) {
  const ends = new Map(items.map((item, index) => [group(item), index]));
  const spans: Item[][] = [];
  const open: Item[] = [];
  const unfinished = new Set<string>();

  for (const [index, item] of items.entries()) {
    open.push(item);
    const key = group(item);
    unfinished.add(key);

    if (ends.get(key) === index) {
      unfinished.delete(key);
    }

    if (unfinished.size === 0) {
      spans.push(open.splice(0));
    }
  }

  return spans;
}

function cutUntouched<Item extends ChapterLesson>(spans: Item[][]): Item[][] {
  const levels: { items: Item[]; size: number }[] = [];

  for (const chapter of spans) {
    const size = countLessonProgress(chapter).total;
    const last = levels.at(-1);

    if (
      !last ||
      last.size >= TARGET_LEVEL_LESSONS ||
      (last.size >= MIN_LEVEL_LESSONS && last.size + size > MAX_LEVEL_LESSONS)
    ) {
      levels.push({ items: chapter, size });
    } else {
      last.items.push(...chapter);
      last.size += size;
    }
  }

  const tail = levels.pop();
  const previous = levels.at(-1);

  if (previous && tail && tail.size < MIN_LEVEL_LESSONS) {
    previous.items.push(...tail.items);
  } else if (tail) {
    levels.push(tail);
  }

  return levels.map((level) => level.items);
}

type Section<Item> = { level: number | null; positions: Map<string, number>; spans: Item[][] };

function sectionFor<Item>(level: number | null): Section<Item> {
  return { level, positions: new Map(), spans: [] };
}

function savedSections<Item>(saved: readonly SavedStop[]) {
  const sections: Section<Item>[] = [];
  const byChapter = new Map<string, Section<Item>>();

  for (const [level, stops] of Map.groupBy(saved, (item) => item.level)) {
    const fixed = level !== null && stops.some((stop) => stop.started || stop.status !== "todo");
    const last = sections.at(-1);

    const section = last?.level === null && !fixed ? last : sectionFor<Item>(fixed ? level : null);

    if (section !== last) {
      sections.push(section);
    }

    for (const stop of stops) {
      const key = chapterKey(stop);

      if (!section.positions.has(key)) {
        section.positions.set(key, section.positions.size);
        byChapter.set(key, section);
      }
    }
  }

  const fresh = sections.findLast((section) => section.level === null) ?? sectionFor<Item>(null);

  if (!sections.includes(fresh)) {
    sections.push(fresh);
  }

  return { byChapter, fresh, sections };
}

type StageInput<Item extends ChapterLesson> = {
  items: readonly Item[];
  order: ChapterOrder;
  prerequisites: ReadonlyMap<string, readonly string[]>;
  saved: readonly SavedStop[];
};

function stageLevels<Item extends ChapterLesson>({
  items,
  order,
  prerequisites,
  saved,
  inHand,
}: StageInput<Item> & { inHand?: string }) {
  const { sections, byChapter, fresh } = savedSections<Item>(saved);

  // Restarting turns at a level boundary would change the next lessons just because one was finished.
  const ordered = orderStageChapters({
    inHand: inHand && byChapter.get(inHand)?.level === null ? inHand : null,
    items,
    order,
    prerequisites,
  });

  const spans = chapterSpans({ group: chapterKey, items: ordered });

  if (sections.length === 1) {
    return cutUntouched(spans);
  }

  const spanKeys = new Map<Item, string>();
  const blocks = new Map<Item, string>();

  for (const [index, span] of spans.entries()) {
    const homes = span.flatMap((item) => byChapter.get(chapterKey(item)) ?? []);
    const section = homes.find((home) => home.level !== null) ?? homes[0] ?? fresh;
    section.spans.push(span);

    for (const item of span) {
      spanKeys.set(item, String(index));

      if (section.level !== null) {
        blocks.set(item, `level:${section.level}`);
      }
    }
  }

  const spanOf = (item: Item) => spanKeys.get(item) ?? chapterKey(item);

  function arrange(section: Section<Item>) {
    if (section.level === null) {
      return section.spans.flat();
    }

    const rank = (span: Item[]) =>
      Math.min(...span.map((item) => section.positions.get(chapterKey(item)) ?? Infinity));

    return orderStageChapters({
      group: spanOf,
      items: section.spans.toSorted((a, b) => rank(a) - rank(b)).flat(),
      order: { kind: "learn" },
      prerequisites,
    });
  }

  const arranged = sections.flatMap((section) => arrange(section));
  const group = (item: Item) => blocks.get(item) ?? spanOf(item);

  const path = orderStageChapters({
    group,
    items: arranged,
    order: { kind: "learn" },
    prerequisites,
  });

  const levels: Item[][] = [];
  const open: Item[][] = [];

  for (const span of chapterSpans({ group, items: path })) {
    if (span.some((item) => blocks.has(item))) {
      levels.push(...cutUntouched(open.splice(0)), span);
    } else {
      open.push(span);
    }
  }

  return [...levels, ...cutUntouched(open)];
}

/** Supply the joined lessons before closers, and the previous path including its closers in saved order. */
export function cutPathLevels<Item extends ChapterLesson>({
  items,
  saved,
  order,
  prerequisites,
}: StageInput<Item>): (Omit<Item, "level"> & { level: number })[] {
  const inHand = findChapterInHand(saved);
  const previous = Map.groupBy(saved, (item) => item.phase);
  const stages = Map.groupBy(items, (item) => item.phase);

  const levels = [...stages].flatMap(([phase, lessons]) =>
    stageLevels({
      inHand: inHand?.phase === phase ? inHand.key : undefined,
      items: lessons,
      order,
      prerequisites,
      saved: previous.get(phase) ?? [],
    }),
  );

  return levels.flatMap((level, index) => level.map((item) => ({ ...item, level: index + 1 })));
}
