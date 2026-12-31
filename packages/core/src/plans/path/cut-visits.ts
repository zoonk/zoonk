import { type ChapterLesson, chapterKey } from "./chapter-turns";

export const LESSONS_PER_STAGE = 4;
const FIRST_STAGE_LESSONS = 2;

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

type Sized = Pick<ChapterLesson, "lessons">;

export function countLessons(items: readonly Sized[]): number {
  return items.reduce((total, item) => total + (item.lessons ?? 1), 0);
}

/** How many lessons each set of a visit holds: as even as they come, the longer ones first. */
export function balanceSizes(size: number): number[] {
  const count = Math.ceil(size / LESSONS_PER_STAGE);

  return Array.from(
    { length: count },
    (_, index) => Math.floor(size / count) + Number(index < size % count),
  );
}

/** A plan opens on a short stage, so its learner ends one on the first day. */
function openingSizes(size: number): number[] {
  return size > FIRST_STAGE_LESSONS
    ? [FIRST_STAGE_LESSONS, ...balanceSizes(size - FIRST_STAGE_LESSONS)]
    : balanceSizes(size);
}

type SplitItem = Sized & Pick<ChapterLesson, "key">;

function takeSlice<Item extends SplitItem>({
  item,
  start,
  taken,
}: {
  item: Slice<Item>;
  start: number;
  taken: number;
}): Slice<Item> {
  if (item.lessons === null) {
    return item;
  }

  const offset = (item.offset ?? 0) + start;
  const key = item.offset === undefined ? item.key : item.key.slice(0, item.key.lastIndexOf("#"));

  return { ...item, key: `${key}#${offset}`, lessons: taken, offset };
}

/** Each item's slices with the set they fall in; what `sizes` has no room for is in the one after. */
export function sliceItems<Item extends SplitItem>({
  items,
  sizes,
}: {
  items: readonly Slice<Item>[];
  sizes: readonly number[];
}): { set: number; slice: Slice<Item> }[][] {
  const cursor = { left: sizes[0] ?? Infinity, set: 0 };

  return items.map((item) => {
    const length = item.lessons ?? 1;
    const slices: { set: number; slice: Slice<Item> }[] = [];

    for (let start = 0; start < length;) {
      while (cursor.left === 0) {
        cursor.set += 1;
        cursor.left = sizes[cursor.set] ?? Infinity;
      }

      const taken = Math.min(cursor.left, length - start);
      slices.push({ set: cursor.set, slice: takeSlice({ item, start, taken }) });
      start += taken;
      cursor.left -= taken;
    }

    return slices;
  });
}

/** Neighboring slices of a topic nobody outlined yet are one row again. */
export function joinSlices<Item extends ChapterLesson>(
  items: readonly Slice<Item>[],
): Slice<Item>[] {
  const joined: Slice<Item>[] = [];

  for (const item of items) {
    const last = joined.at(-1);

    if (
      last &&
      last.lessons !== null &&
      item.lessons !== null &&
      last.skillId === item.skillId &&
      last.status === item.status &&
      last.offset !== undefined &&
      last.offset + last.lessons === item.offset
    ) {
      joined[joined.length - 1] = { ...last, lessons: last.lessons + item.lessons };
    } else {
      joined.push(item);
    }
  }

  return joined;
}

/**
 * Each visit to a chapter in sets of up to four lessons, a stage's each. `opens` when the first of
 * them is the plan's first stage.
 */
export function cutVisits<Item extends ChapterLesson>(
  items: readonly Slice<Item>[],
  { opens = false }: { opens?: boolean } = {},
): Slice<Item>[][] {
  return runsOf(joinSlices(items), chapterKey).flatMap((visit, index) => {
    const size = countLessons(visit);
    const sizes = opens && index === 0 ? openingSizes(size) : balanceSizes(size);
    const slices = sliceItems({ items: visit, sizes }).flat();

    return runsOf(slices, ({ set }) => set).map((own) => own.map(({ slice }) => slice));
  });
}
