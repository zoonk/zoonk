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

function balance<Item extends ChapterLesson>(visit: readonly Slice<Item>[]): Slice<Item>[][] {
  const size = visit.reduce((total, item) => total + (item.lessons ?? 1), 0);
  const count = Math.ceil(size / LESSONS_PER_BLOCK);
  const small = Math.floor(size / count);
  const blocks: Slice<Item>[][] = [];
  const cursor = { left: 0 };

  for (const item of visit) {
    const length = item.lessons ?? 1;

    for (let start = 0; start < length;) {
      if (!cursor.left) {
        cursor.left = small + Number(blocks.length < size % count);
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
