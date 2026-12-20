import { isWorkFinished } from "../_utils/work-progress";
import { type ChapterLesson, chapterKey } from "./chapter-turns";
import { type Slice, lessonBlocks, runsOf } from "./lesson-blocks";
import { type Closer, type SavedStop } from "./opening-chapters";
import { listNeeds, orderGroups } from "./order-stage-chapters";

export type LessonBlock<Item> = { items: Slice<Item>[]; saved?: Closer };

export type CutPathStage<Item> = { id: number | null; blocks: LessonBlock<Item>[] };

function savedBlocks(stops: readonly SavedStop[]) {
  const blocks: LessonBlock<ChapterLesson>[] = [];
  const open: ChapterLesson[] = [];

  function close() {
    blocks.push(...lessonBlocks(open.splice(0)).map((items) => ({ items })));
  }

  for (const stop of stops) {
    if ("firstLessonKey" in stop) {
      close();
      const block = blocks.at(-1);

      if (block) {
        block.saved = stop;
      }
    } else {
      open.push(stop);
    }
  }

  close();
  return blocks;
}

function replacements<Item extends ChapterLesson>({
  items,
  saved,
}: {
  items: Slice<Item>[];
  saved: readonly SavedStop[];
}) {
  const written = new Set(
    saved.filter((stop) => "lessons" in stop && stop.lessons === null).map((stop) => stop.key),
  );

  const added = items.filter((item) => !written.has(item.key));
  const topics = Map.groupBy(added, (item) => item.skillId);
  const slots = new Map<string, Slice<Item>[]>();

  const estimates = saved.flatMap((stop) =>
    "lessons" in stop && stop.lessons !== null ? [stop] : [],
  );

  for (const [id, slices] of Map.groupBy(estimates, (stop) => stop.skillId)) {
    const blocks = lessonBlocks(topics.get(id) ?? []);

    for (const [index, slice] of slices.entries()) {
      slots.set(slice.key, blocks[index] ?? []);
    }
  }

  return slots;
}

type Place = {
  section: number;
  position: number;
  stage: number | null;
  block?: LessonBlock<ChapterLesson>;
};

function savedPlaces<Item extends ChapterLesson>({
  fixed,
  items,
  saved,
}: {
  fixed: ReadonlySet<number>;
  items: Slice<Item>[];
  saved: readonly SavedStop[];
}) {
  const places = new Map<string, Place>();
  const sizes = new Map<number, number>();
  const slots = replacements({ items, saved });
  const cursor = { section: 0 };

  for (const [stage, stops] of Map.groupBy(saved, (item) => item.stage)) {
    if (stage === null || !fixed.has(stage)) {
      for (const stop of stops) {
        for (const item of slots.get(stop.key) ?? [stop]) {
          places.set(item.key, { position: 0, section: cursor.section, stage: null });
        }
      }
    } else {
      const section = cursor.section + 1;
      const blocks = savedBlocks(stops);
      cursor.section = section + 1;
      sizes.set(stage, blocks.length);

      for (const block of blocks) {
        for (const item of block.items.flatMap((row) => slots.get(row.key) ?? [row])) {
          places.set(item.key, { block, position: places.size, section, stage });
        }
      }
    }
  }

  return { places, sizes };
}

/**
 * A kept stage holds what the learner reached, and waits for nothing. A lesson in it they haven't
 * reached leaves for its own place when it sits ahead of the lesson they're on, or now builds on a
 * topic the kept stages don't teach before it.
 */
function keepReached<Item extends ChapterLesson>({
  current,
  items,
  places,
  prerequisites,
  saved,
  studiedSkillIds,
}: {
  current: string | null;
  items: Slice<Item>[];
  places: Map<string, Place>;
  prerequisites: ReadonlyMap<string, readonly string[]>;
  saved: readonly SavedStop[];
  studiedSkillIds?: ReadonlySet<string>;
}): Set<string> {
  const started = new Set(saved.flatMap((stop) => (stop.started ? [stop.key] : [])));
  const needs = listNeeds({ items, prerequisites, studiedSkillIds });
  const kept = new Set<string>();
  const at = (item: Item) => places.get(item.key) ?? { position: 0, section: 0, stage: null };

  const staged = items
    .filter((item) => at(item).stage !== null)
    .toSorted((a, b) => at(a).section - at(b).section || at(a).position - at(b).position);

  const index = staged.findIndex((item) => item.key === current);
  // Off every kept stage, the lesson the learner is on comes after all of them.
  const lead = index === -1 && current !== null ? staged.length : index;

  for (const [position, item] of staged.entries()) {
    const reached = item.status !== "todo" || started.has(item.key) || item.key === current;

    const ready =
      position > lead &&
      needs(item).every((other) => kept.has(other.key) || isWorkFinished(other.status));

    if (reached || ready) {
      kept.add(item.key);
    } else {
      places.delete(item.key);
    }
  }

  return kept;
}

/** Where what's left to do starts: right after the lesson the learner is on. */
function placeCurrent({ current, places }: { current: string | null; places: Map<string, Place> }) {
  if (current === null) {
    return 0;
  }

  const kept = [...places.values()].filter((place) => place.stage !== null);

  const now = places.get(current) ?? {
    position: -1,
    section: Math.max(0, ...kept.map((place) => place.section)) + 1,
    stage: null,
  };

  places.set(current, now);
  return now.section + Number(now.stage !== null);
}

/**
 * Lessons keep their kept stage's place and, untouched, their side of it while the new order agrees.
 * Nothing the learner hasn't reached goes ahead of the lesson they're on.
 */
function arrange<Item extends ChapterLesson>({
  current,
  items,
  places,
}: {
  current: string | null;
  items: Slice<Item>[];
  places: Map<string, Place>;
}) {
  const floor = placeCurrent({ current, places });
  const first = items.find((item) => places.has(item.key));
  const home = first && places.get(first.key);
  const cursor = { section: home?.section ?? 0 };

  for (const item of items) {
    const saved = places.get(item.key);
    const behind = saved?.stage === null && item.key !== current;

    const place =
      behind && (saved.section < cursor.section || saved.section < floor) ? undefined : saved;

    if (place) {
      cursor.section = place.section + Number(place.stage !== null);
    } else {
      const earlier =
        first && (item.round < first.round || (item.courseLevel ?? 0) < (first.courseLevel ?? 0));

      const side = earlier ? -1 : 1;

      const section =
        home?.stage && cursor.section === home.section ? home.section + side : cursor.section;

      places.set(item.key, { position: 0, section: Math.max(section, floor), stage: null });
    }
  }

  return items.toSorted((a, b) => {
    const left = places.get(a.key);
    const right = places.get(b.key);

    return (
      (left?.section ?? 0) - (right?.section ?? 0) || (left?.position ?? 0) - (right?.position ?? 0)
    );
  });
}

export function keepStages<Item extends ChapterLesson>({
  current = null,
  fixed,
  items,
  most,
  saved,
  prerequisites,
  studiedSkillIds,
}: {
  /** The lesson the learner is on: the one they started, or the goal's lesson 1 while it leads. */
  current?: string | null;
  fixed: ReadonlySet<number>;
  items: Slice<Item>[];
  /** The most blocks a stage takes back after lessons left it. */
  most: number;
  saved: readonly SavedStop[];
  prerequisites: ReadonlyMap<string, readonly string[]>;
  studiedSkillIds?: ReadonlySet<string>;
}) {
  const { places, sizes } = savedPlaces({ fixed, items, saved });
  const kept = keepReached({ current, items, places, prerequisites, saved, studiedSkillIds });
  const arranged = arrange({ current, items, places });
  const group = new Map<string, string>();
  const stageOf = (item: Item) => places.get(item.key)?.stage ?? null;
  const visit = (item: Item) => `${stageOf(item)}:${chapterKey(item)}:${item.round}`;

  for (const [index, run] of runsOf(arranged, visit).entries()) {
    for (const item of run) {
      const stage = stageOf(item);
      group.set(item.key, stage === null ? `visit:${index}` : `stage:${stage}`);
    }
  }

  if (current !== null && places.get(current)?.stage === null) {
    group.set(current, "current");
  }

  const ordered = orderGroups({
    group: (item) => group.get(item.key) ?? item.key,
    items: arranged,
    order: { kind: "learn" },
    placed: new Set([...kept, ...(current === null ? [] : [current])]),
    prerequisites,
    studiedSkillIds,
  });

  const capped = new Map([...sizes].map(([stage, size]) => [stage, Math.min(size, most)]));

  return collectSections({ ordered, places, sizes: capped });
}

/** A kept stage the learner's lessons left takes the next ones in order, back to its saved blocks. */
function collectSections<Item extends ChapterLesson>({
  ordered,
  places,
  sizes,
}: {
  ordered: Slice<Item>[];
  places: Map<string, Place>;
  sizes: ReadonlyMap<number, number>;
}) {
  const stageOf = (item: Item) => places.get(item.key)?.stage ?? null;
  const blockOf = (item: Item) => places.get(item.key)?.block;
  const queue = [...ordered];
  const sections: { items: Slice<Item>[]; stage: CutPathStage<Item> | null }[] = [];

  for (let start = 0; start < queue.length;) {
    const first = queue[start];
    const id = first ? stageOf(first) : null;

    if (id === null) {
      const open = sections.at(-1);

      if (first && open?.stage === null) {
        open.items.push(first);
      } else if (first) {
        sections.push({ items: [first], stage: null });
      }

      start += 1;
    } else {
      const end = queue.findLastIndex((item) => stageOf(item) === id) + 1;
      const own = queue.slice(start, end);

      const blocks: LessonBlock<Item>[] = runsOf(own, blockOf).flatMap((rows) => {
        const block = rows[0] && blockOf(rows[0]);

        return block
          ? [{ items: rows, saved: block.saved }]
          : lessonBlocks(rows).map((lessons) => ({ items: lessons }));
      });

      const next = queue.findIndex((item, index) => index >= end && stageOf(item) !== null);
      const after = queue.slice(end, next === -1 ? queue.length : next);
      const free = lessonBlocks(after);
      const fill = free.slice(0, Math.max(0, (sizes.get(id) ?? 0) - blocks.length));

      queue.splice(end, after.length, ...free.flat());

      sections.push({
        items: [...own, ...fill.flat()],
        stage: { blocks: [...blocks, ...fill.map((lessons) => ({ items: lessons }))], id },
      });

      start = end + fill.flat().length;
    }
  }

  return sections;
}
