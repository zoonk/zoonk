import { type ChapterLesson, chapterKey } from "./chapter-turns";
import { type Slice, lessonBlocks, listRowBlocks, runsOf } from "./lesson-blocks";
import { type Closer, type SavedStop } from "./opening-chapters";
import { orderGroups } from "./order-stage-chapters";

export type LessonBlock<Item> = { items: Slice<Item>[]; saved?: Closer };

export type CutPathStage<Item> = { id: number | null; blocks: LessonBlock<Item>[] };

function savedBlocks(stops: readonly SavedStop[]) {
  const blocks: LessonBlock<ChapterLesson>[] = [];
  const open: ChapterLesson[] = [];

  function close() {
    blocks.push(...listRowBlocks(open.splice(0)).map((items) => ({ items })));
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
    const own = topics.get(id) ?? [];
    const grew = own.some((item) => item.lessons === null);

    // With nothing written since, a slice stays itself: cutting them again would pull later ones in.
    const isSame = (item: Item, slice: ChapterLesson) =>
      !grew && item.key === slice.key && item.lessons === slice.lessons;

    const changed = slices.filter((slice) => !own.some((item) => isSame(item, slice)));

    const blocks = lessonBlocks(own.filter((item) => !slices.some((slice) => isSame(item, slice))));

    for (const slice of slices) {
      const same = own.filter((item) => isSame(item, slice));
      slots.set(slice.key, same.length > 0 ? same : (blocks[changed.indexOf(slice)] ?? []));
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

export function isReached({
  started,
  status,
}: {
  started?: boolean;
  status: Closer["status"];
}): boolean {
  return Boolean(started) || status === "done" || status === "skipped";
}

/**
 * A kept stage keeps its blocks. One longer than any stage is cut, which only an earlier fault made,
 * keeps them through the last the learner reached, and the next one while that block's practice is
 * under way or over, so it never becomes the stage's fight.
 */
function keptBlocks({ most, stops }: { most: number; stops: readonly SavedStop[] }) {
  const blocks = savedBlocks(stops);

  const last = blocks.findLastIndex((block) => !isUntouched(block));
  const practice = blocks[last]?.saved;
  const end = practice?.kind === "practice" && isReached(practice) ? last + 2 : last + 1;

  return blocks.slice(0, Math.max(most, end));
}

function savedPlaces<Item extends ChapterLesson>({
  fixed,
  items,
  most,
  saved,
}: {
  fixed: ReadonlySet<number>;
  items: Slice<Item>[];
  most: number;
  saved: readonly SavedStop[];
}) {
  const places = new Map<string, Place>();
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
      cursor.section = section + 1;

      for (const block of keptBlocks({ most, stops })) {
        for (const item of block.items.flatMap((row) => slots.get(row.key) ?? [row])) {
          places.set(item.key, { block, position: places.size, section, stage });
        }
      }
    }
  }

  return places;
}

/**
 * Untouched lessons keep their side of a kept stage while the new order agrees, and no topic new to
 * the plan goes ahead of the stage holding the lesson the learner started.
 */
function arrange<Item extends ChapterLesson>({
  items,
  places,
  saved,
  started,
}: {
  items: Slice<Item>[];
  places: Map<string, Place>;
  saved: readonly SavedStop[];
  started: ReadonlySet<string>;
}) {
  const chapters = new Set(
    saved.flatMap((stop) => ("firstLessonKey" in stop ? [] : chapterKey(stop))),
  );

  const anchors = [...started].flatMap((key) => {
    const place = places.get(key);
    return place && place.stage !== null ? [place.section + 1] : [];
  });

  const floor = anchors.length > 0 ? Math.min(...anchors) : 0;
  const first = items.find((item) => places.has(item.key));
  const home = first && places.get(first.key);
  const cursor = { section: home?.section ?? 0 };

  for (const item of items) {
    const before = places.get(item.key);
    const place = before?.stage === null && before.section < cursor.section ? undefined : before;

    if (place) {
      cursor.section = place.section + Number(place.stage !== null);
    } else {
      const earlier =
        first && (item.round < first.round || (item.courseLevel ?? 0) < (first.courseLevel ?? 0));

      const side = earlier ? -1 : 1;

      const section =
        home?.stage && cursor.section === home.section ? home.section + side : cursor.section;

      places.set(item.key, {
        position: 0,
        section: before || chapters.has(chapterKey(item)) ? section : Math.max(section, floor),
        stage: null,
      });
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

function isUntouched(block: LessonBlock<ChapterLesson>): boolean {
  return !block.items.some((item) => isReached(item)) && !(block.saved && isReached(block.saved));
}

/**
 * The goal's lesson 1 opens the kept stage that holds it: its block moves to the front, lesson 1
 * first, and the untouched blocks the stage saved ahead of it go back to their place in the order,
 * never ahead of that stage, with the untouched blocks after it that build on them. It stays put
 * once its block's practice began.
 */
function leadStage({
  opening,
  places,
  prerequisites,
}: {
  opening: string | null;
  places: Map<string, Place>;
  prerequisites: ReadonlyMap<string, readonly string[]>;
}) {
  const place = opening === null ? undefined : places.get(opening);
  const closer = place?.block?.saved;

  if (opening === null || !place?.block || (closer && isReached(closer))) {
    return;
  }

  const own = [...places].filter(([, other]) => other.stage === place.stage);
  const blocks = [...new Set(own.flatMap(([, other]) => other.block ?? []))];
  const index = blocks.indexOf(place.block);
  const released = new Set(blocks.slice(0, index).filter((block) => isUntouched(block)));
  const skills = new Set([...released].flatMap((block) => block.items.map((item) => item.skillId)));

  for (const block of blocks.slice(index + 1)) {
    const buildsOn = block.items.some((item) =>
      (prerequisites.get(item.skillId ?? "") ?? []).some((id) => skills.has(id)),
    );

    if (buildsOn && isUntouched(block)) {
      released.add(block);
      block.items.forEach((item) => skills.add(item.skillId));
    }
  }

  for (const [key, other] of own) {
    if (other.block && released.has(other.block)) {
      places.set(key, { position: 0, section: place.section + 1, stage: null });
    }
  }

  const sameBlock = own.filter(([key, other]) => other.block === place.block && key !== opening);

  for (const [entry, [key, other]] of [[opening, place] as const, ...sameBlock].entries()) {
    places.set(key, { ...other, position: entry - sameBlock.length - 1 });
  }
}

export function keepStages<Item extends ChapterLesson>({
  ahead = new Set(),
  fixed,
  items,
  most,
  opening = null,
  saved,
  prerequisites,
  studiedSkillIds,
}: {
  /** The topics the learner asked for next: they wait for nothing. */
  ahead?: ReadonlySet<string>;
  fixed: ReadonlySet<number>;
  items: Slice<Item>[];
  /** The most blocks a stage is cut into. */
  most: number;
  /** The goal's lesson 1 while it leads: it waits for nothing. */
  opening?: string | null;
  saved: readonly SavedStop[];
  prerequisites: ReadonlyMap<string, readonly string[]>;
  studiedSkillIds?: ReadonlySet<string>;
}) {
  const places = savedPlaces({ fixed, items, most, saved });
  leadStage({ opening, places, prerequisites });
  const kept = new Set([...places].flatMap(([key, place]) => (place.stage === null ? [] : [key])));

  const started = new Set(
    saved.flatMap((stop) =>
      stop.started ? ["firstLessonKey" in stop ? stop.firstLessonKey : stop.key] : [],
    ),
  );

  const arranged = arrange({ items, places, saved, started });
  const group = new Map<string, string>();
  const stageOf = (item: Item) => places.get(item.key)?.stage ?? null;
  const visit = (item: Item) => `${stageOf(item)}:${chapterKey(item)}:${item.round}`;

  for (const [index, run] of runsOf(arranged, visit).entries()) {
    for (const item of run) {
      const stage = stageOf(item);
      group.set(item.key, stage === null ? `visit:${index}` : `stage:${stage}`);
    }
  }

  if (opening !== null && !kept.has(opening)) {
    group.set(opening, "opening");
  }

  const ordered = orderGroups({
    group: (item) => group.get(item.key) ?? item.key,
    items: arranged,
    order: { kind: "learn" },
    placed: new Set([
      ...kept,
      ...items.flatMap((item) => (ahead.has(item.skillId ?? "") ? [item.key] : [])),
      ...(opening === null ? [] : [opening]),
    ]),
    prerequisites,
    studiedSkillIds,
  });

  return collectSections({ ordered, places });
}

function collectSections<Item extends ChapterLesson>({
  ordered,
  places,
}: {
  ordered: Slice<Item>[];
  places: Map<string, Place>;
}) {
  const stageOf = (item: Item) => places.get(item.key)?.stage ?? null;
  const blockOf = (item: Item) => places.get(item.key)?.block;
  const last = new Map(ordered.map((item, index) => [stageOf(item), index]));
  const sections: { items: Slice<Item>[]; stage: CutPathStage<Item> | null }[] = [];

  for (let start = 0; start < ordered.length;) {
    const first = ordered[start];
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
      const end = (last.get(id) ?? start) + 1;
      const items = ordered.slice(start, end);

      const blocks = runsOf(items, blockOf).flatMap((rows) => {
        const block = rows[0] && blockOf(rows[0]);

        return block
          ? [{ items: rows, saved: block.saved }]
          : lessonBlocks(rows).map((lessons) => ({ items: lessons }));
      });

      sections.push({ items, stage: { blocks, id } });
      start = end;
    }
  }

  return sections;
}
