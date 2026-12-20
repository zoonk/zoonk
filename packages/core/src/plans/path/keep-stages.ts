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

      for (const block of savedBlocks(stops)) {
        for (const item of block.items.flatMap((row) => slots.get(row.key) ?? [row])) {
          places.set(item.key, { block, position: places.size, section, stage });
        }
      }
    }
  }

  return places;
}

/**
 * A kept stage is where the learner is, so it waits for nothing. A lesson in it they haven't reached
 * leaves for its own place when it now builds on a topic the kept stages don't teach before it, or
 * when it sits ahead of the goal's lesson 1, which leads.
 */
function keepReached<Item extends ChapterLesson>({
  items,
  opening,
  places,
  prerequisites,
  saved,
  studiedSkillIds,
}: {
  items: Slice<Item>[];
  opening: ReadonlySet<string>;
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

  const lead = staged.findIndex((item) => opening.has(item.key));

  for (const [index, item] of staged.entries()) {
    const reached = item.status !== "todo" || started.has(item.key) || opening.has(item.key);
    const ahead = index < lead;

    const ready =
      !ahead && needs(item).every((other) => kept.has(other.key) || isWorkFinished(other.status));

    if (reached || ready) {
      kept.add(item.key);
    } else {
      places.delete(item.key);
    }
  }

  return kept;
}

function arrange<Item extends ChapterLesson>(items: Slice<Item>[], places: Map<string, Place>) {
  const first = items.find((item) => places.has(item.key));
  const home = first && places.get(first.key);
  const cursor = { section: home?.section ?? 0 };

  for (const item of items) {
    const saved = places.get(item.key);
    // An untouched lesson stays before a kept stage only while the new order keeps it there too.
    const place = saved?.stage === null && saved.section < cursor.section ? undefined : saved;

    if (place) {
      cursor.section = place.section + Number(place.stage !== null);
    } else {
      const earlier =
        first && (item.round < first.round || (item.courseLevel ?? 0) < (first.courseLevel ?? 0));

      const side = earlier ? -1 : 1;

      const section =
        home?.stage && cursor.section === home.section ? home.section + side : cursor.section;

      places.set(item.key, { position: 0, section, stage: null });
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
  fixed,
  items,
  opening = new Set(),
  saved,
  prerequisites,
  studiedSkillIds,
}: {
  fixed: ReadonlySet<number>;
  items: Slice<Item>[];
  opening?: ReadonlySet<string>;
  saved: readonly SavedStop[];
  prerequisites: ReadonlyMap<string, readonly string[]>;
  studiedSkillIds?: ReadonlySet<string>;
}) {
  const places = savedPlaces({ fixed, items, saved });
  const kept = keepReached({ items, opening, places, prerequisites, saved, studiedSkillIds });
  const arranged = arrange(items, places);
  const group = new Map<string, string>();
  const stageOf = (item: Item) => places.get(item.key)?.stage ?? null;
  const visit = (item: Item) => `${stageOf(item)}:${chapterKey(item)}:${item.round}`;

  for (const [index, run] of runsOf(arranged, visit).entries()) {
    for (const item of run) {
      const stage = stageOf(item);
      group.set(item.key, stage === null ? `visit:${index}` : `stage:${stage}`);
    }
  }

  const ordered = orderGroups({
    group: (item) => group.get(item.key) ?? item.key,
    items: arranged,
    order: { kind: "learn" },
    placed: new Set([...kept, ...opening]),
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
