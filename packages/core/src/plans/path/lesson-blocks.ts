import { type ChapterLesson, chapterKey } from "./chapter-turns";

const LESSONS_PER_BLOCK = 4;

export type Slice<Item> = Item & { offset?: number };

export function runsOf<Item, Key>(items: readonly Item[], key: (item: Item) => Key): Item[][] {
  const runs: Item[][] = [];

  for (const item of items) {
    const last = runs.at(-1);

    if (last?.[0] && key(last[0]) === key(item)) {
      last.push(item);
    } else {
      runs.push([item]);
    }
  }

  return runs;
}

type BlockRow = Pick<ChapterLesson, "chapterId" | "key" | "lessons" | "skillId">;

/** How many lessons each set of a visit holds: as even as they come, the longer ones first. */
function balanceSizes(visit: readonly Pick<BlockRow, "lessons">[]): number[] {
  const size = visit.reduce((total, item) => total + (item.lessons ?? 1), 0);
  const count = Math.ceil(size / LESSONS_PER_BLOCK);

  return Array.from(
    { length: count },
    (_, index) => Math.floor(size / count) + Number(index < size % count),
  );
}

function balance<Item extends ChapterLesson>(visit: readonly Slice<Item>[]): Slice<Item>[][] {
  const sizes = balanceSizes(visit);
  const blocks: Slice<Item>[][] = [];
  const cursor = { left: 0 };

  for (const item of visit) {
    const length = item.lessons ?? 1;

    for (let start = 0; start < length;) {
      if (!cursor.left) {
        cursor.left = sizes[blocks.length] ?? LESSONS_PER_BLOCK;
        blocks.push([]);
      }

      const taken = Math.min(cursor.left, length - start);
      const offset = (item.offset ?? 0) + start;

      const key =
        item.offset === undefined ? item.key : item.key.slice(0, item.key.lastIndexOf("#"));

      blocks
        .at(-1)
        ?.push(
          item.lessons === null
            ? item
            : { ...item, key: `${key}#${offset}`, lessons: taken, offset },
        );

      start += taken;
      cursor.left -= taken;
    }
  }

  return blocks;
}

export function lessonBlocks<Item extends ChapterLesson>(items: readonly Slice<Item>[]) {
  return runsOf(items, chapterKey).flatMap((visit) => balance(visit));
}

/**
 * The same sets read back from saved rows, which nothing on them marks: a visit to a chapter, balanced
 * into sets of up to four lessons. A row stays whole, so a topic written longer than it was planned
 * makes a longer set.
 */
export function listRowBlocks<Item extends BlockRow>(rows: readonly Item[]): Item[][] {
  return runsOf(rows, chapterKey).flatMap((visit) => {
    const sizes = balanceSizes(visit);
    const blocks: Item[][] = [];
    const cursor = { left: 0 };

    for (const item of visit) {
      if (cursor.left <= 0) {
        cursor.left = sizes[blocks.length] ?? LESSONS_PER_BLOCK;
        blocks.push([]);
      }

      blocks.at(-1)?.push(item);
      cursor.left -= item.lessons ?? 1;
    }

    return blocks;
  });
}
