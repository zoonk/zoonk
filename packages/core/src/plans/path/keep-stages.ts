import { type ChapterLesson, chapterKey } from "./chapter-turns";
import { type Slice, cutVisits, joinSlices, runsOf, sliceItems } from "./cut-visits";
import { type SavedStop } from "./opening-chapters";
import { orderGroups } from "./order-stage-chapters";
import { type SavedGroup, type SavedStage, isReached } from "./saved-groups";

export type CutStage<Item> = { id: number | null; items: Slice<Item>[] };

export type PathSection<Item> = { group: SavedGroup | null; stages: CutStage<Item>[] };

/**
 * A topic nobody had outlined was saved in slices. What it holds now fills them in order, and the
 * lessons they have no room for come after.
 */
function fillSlices<Item extends ChapterLesson>({
  items,
  saved,
}: {
  items: readonly Slice<Item>[];
  saved: readonly SavedStop[];
}) {
  const lessons = saved.flatMap((stop) => ("firstLessonKey" in stop ? [] : [stop]));
  const written = new Set(lessons.flatMap((stop) => (stop.lessons === null ? [stop.key] : [])));
  const joined = joinSlices(items);

  const topics = Map.groupBy(
    joined.filter((item) => !written.has(item.key)),
    (item) => item.skillId,
  );

  const estimates = Map.groupBy(
    lessons.filter((stop) => stop.lessons !== null),
    (stop) => stop.skillId,
  );

  const pieces = new Map<Slice<Item>, Slice<Item>[]>();
  const slots = new Map<string, Slice<Item>[]>();

  for (const [skillId, slices] of estimates) {
    const own = topics.get(skillId) ?? [];
    const cut = sliceItems({ items: own, sizes: slices.map((slice) => slice.lessons ?? 1) });

    own.forEach((item, index) => pieces.set(item, cut[index]?.map(({ slice }) => slice) ?? []));

    slices.forEach(({ key }, index) =>
      slots.set(
        key,
        cut.flat().flatMap(({ set, slice }) => (set === index ? [slice] : [])),
      ),
    );
  }

  return { items: joined.flatMap((item) => pieces.get(item) ?? [item]), slots };
}

type Place = { group: SavedGroup | null; position: number; section: number; stage?: SavedStage };

function savedPlaces<Item extends ChapterLesson>({
  groups,
  saved,
  slots,
}: {
  groups: readonly SavedGroup[];
  saved: readonly SavedStop[];
  slots: ReadonlyMap<string, Slice<Item>[]>;
}) {
  const homes = new Map(
    groups
      .filter((group) => group.begun)
      .flatMap((group) =>
        group.stages.flatMap((stage) => stage.items.map(({ key }) => [key, { group, stage }])),
      ),
  );

  const places = new Map<string, Place>();
  const sections = new Map<SavedGroup, number>();
  const cursor = { section: 0 };

  for (const { key } of saved) {
    const home = homes.get(key);
    const keys = slots.get(key)?.map((item) => item.key) ?? [key];

    if (home && !sections.has(home.group)) {
      sections.set(home.group, cursor.section + 1);
      cursor.section += 2;
    }

    for (const placed of keys) {
      places.set(
        placed,
        home
          ? { ...home, position: places.size, section: sections.get(home.group) ?? 0 }
          : { group: null, position: 0, section: cursor.section },
      );
    }
  }

  return places;
}

/**
 * Untouched lessons keep their side of what's begun while the new order agrees, and no topic new to
 * the plan goes ahead of the stage holding the lesson the learner started.
 */
function arrange<Item extends ChapterLesson>({
  items,
  places,
  saved,
}: {
  items: Slice<Item>[];
  places: Map<string, Place>;
  saved: readonly SavedStop[];
}) {
  const chapters = new Set(
    saved.flatMap((stop) => ("firstLessonKey" in stop ? [] : chapterKey(stop))),
  );

  const started = new Set(
    saved.flatMap((stop) =>
      stop.started ? ["firstLessonKey" in stop ? stop.firstLessonKey : stop.key] : [],
    ),
  );

  const anchors = [...started].flatMap((key) => {
    const place = places.get(key);
    return place?.group ? [place.section + 1] : [];
  });

  const floor = anchors.length > 0 ? Math.min(...anchors) : 0;
  const first = items.find((item) => places.has(item.key));
  const home = first && places.get(first.key);
  const cursor = { section: home?.section ?? 0 };

  for (const item of items) {
    const before = places.get(item.key);

    const place = before?.group === null && before.section < cursor.section ? undefined : before;

    if (place) {
      cursor.section = place.section + Number(place.group !== null);
    } else {
      const earlier =
        first && (item.round < first.round || (item.courseLevel ?? 0) < (first.courseLevel ?? 0));

      const side = earlier ? -1 : 1;

      const section =
        home?.group && cursor.section === home.section ? home.section + side : cursor.section;

      places.set(item.key, {
        group: null,
        position: 0,
        section: before || chapters.has(chapterKey(item)) ? section : Math.max(section, floor),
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

function isUntouched(stage: SavedStage): boolean {
  return !stage.items.some((item) => isReached(item));
}

/**
 * The goal's lesson 1 opens the begun group that holds it: its stage moves to the front, lesson 1
 * first, and the untouched stages saved ahead of it go back to their place in the order, never
 * ahead of that group, with the untouched stages after it that build on them. It stays put once
 * the group's closer began.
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

  if (
    opening === null ||
    !place?.group ||
    !place.stage ||
    (place.group.closer && isReached(place.group.closer))
  ) {
    return;
  }

  const { stages } = place.group;
  const index = stages.indexOf(place.stage);
  const released = new Set(stages.slice(0, index).filter((stage) => isUntouched(stage)));
  const skills = new Set([...released].flatMap((stage) => stage.items.map((item) => item.skillId)));

  for (const stage of stages.slice(index + 1)) {
    const buildsOn = stage.items.some((item) =>
      (prerequisites.get(item.skillId ?? "") ?? []).some((id) => skills.has(id)),
    );

    if (buildsOn && isUntouched(stage)) {
      released.add(stage);
      stage.items.forEach((item) => skills.add(item.skillId));
    }
  }

  const own = [...places].filter(([, other]) => other.group === place.group);

  for (const [key, other] of own) {
    if (other.stage && released.has(other.stage)) {
      places.set(key, { group: null, position: 0, section: place.section + 1 });
    }
  }

  const sameStage = own.filter(([key, other]) => other.stage === place.stage && key !== opening);

  for (const [entry, [key, other]] of [[opening, place] as const, ...sameStage].entries()) {
    places.set(key, { ...other, position: entry - sameStage.length - 1 });
  }
}

/** The path in order, in what stays put and what's cut again around it. */
export function keepStages<Item extends ChapterLesson>({
  ahead = new Set(),
  groups,
  items,
  opening = null,
  saved,
  prerequisites,
  studiedSkillIds,
}: {
  /** The topics the learner asked for next: they wait for nothing. */
  ahead?: ReadonlySet<string>;
  groups: readonly SavedGroup[];
  items: readonly Slice<Item>[];
  /** The goal's lesson 1 while it leads: it waits for nothing. */
  opening?: string | null;
  saved: readonly SavedStop[];
  prerequisites: ReadonlyMap<string, readonly string[]>;
  studiedSkillIds?: ReadonlySet<string>;
}): PathSection<Item>[] {
  const filled = fillSlices({ items, saved });
  const places = savedPlaces({ groups, saved, slots: filled.slots });
  leadStage({ opening, places, prerequisites });
  const kept = new Set([...places].flatMap(([key, place]) => (place.group ? [key] : [])));

  const arranged = arrange({ items: filled.items, places, saved });
  const turns = new Map<string, string>();
  const groupOf = (item: Item) => places.get(item.key)?.group ?? null;

  const visit = (item: Item) => {
    const group = groupOf(item);
    return group ? `group:${groups.indexOf(group)}` : `visit:${chapterKey(item)}:${item.round}`;
  };

  for (const [index, run] of runsOf(arranged, visit).entries()) {
    for (const item of run) {
      turns.set(item.key, groupOf(item) ? visit(item) : `visit:${index}`);
    }
  }

  if (opening !== null && !kept.has(opening)) {
    turns.set(opening, "opening");
  }

  const ordered = orderGroups({
    group: (item) => turns.get(item.key) ?? item.key,
    items: arranged,
    order: { kind: "learn" },
    placed: new Set([
      ...kept,
      ...arranged.flatMap((item) => (ahead.has(item.skillId ?? "") ? [item.key] : [])),
      ...(opening === null ? [] : [opening]),
    ]),
    prerequisites,
    studiedSkillIds,
  });

  return collectSections({ ordered, places });
}

/**
 * A topic saved in slices can hold several units once it's written, and a stage teaches one. The
 * lessons a stage was saved with stay together, with the first of those units.
 */
function splitWritten<Item extends ChapterLesson>({
  items,
  stage,
}: {
  items: readonly Slice<Item>[];
  stage: SavedStage;
}): Slice<Item>[][] {
  const saved = new Set(stage.items.map((item) => item.key));
  const joined = joinSlices(items);
  const first = joined.find((item) => !saved.has(item.key));

  return runsOf(joined, (item) =>
    saved.has(item.key) || (first && chapterKey(item) === chapterKey(first))
      ? null
      : chapterKey(item),
  );
}

function collectSections<Item extends ChapterLesson>({
  ordered,
  places,
}: {
  ordered: Slice<Item>[];
  places: Map<string, Place>;
}): PathSection<Item>[] {
  const groupOf = (item: Item) => places.get(item.key)?.group ?? null;
  const last = new Map(ordered.map((item, index) => [groupOf(item), index]));
  const sections: PathSection<Item>[] = [];

  for (let start = 0; start < ordered.length;) {
    const first = ordered[start];
    const group = first ? groupOf(first) : null;

    const end = group
      ? (last.get(group) ?? start) + 1
      : ordered.findIndex((item, index) => index > start && groupOf(item) !== null);

    const rows = ordered.slice(start, end === -1 ? undefined : end);

    sections.push({
      group,
      stages: runsOf(rows, (item) => places.get(item.key)?.stage).flatMap((own) => {
        const stage = own[0] && places.get(own[0].key)?.stage;

        return stage
          ? splitWritten({ items: own, stage }).map((unit, index) => ({
              id: index === 0 ? stage.id : null,
              items: unit,
            }))
          : cutLevels(own, { opens: sections.length === 0 && !group });
      }),
    });

    start += rows.length;
  }

  return sections;
}

/** Lessons in path order cut into stages of one visit each. `opens` when the plan starts here. */
export function cutLevels<Item extends ChapterLesson>(
  items: readonly Slice<Item>[],
  { opens }: { opens: boolean },
): CutStage<Item>[] {
  return runsOf(items, (item) => item.courseLevel).flatMap((level, index) =>
    cutVisits(level, { opens: opens && index === 0 }).map((own) => ({ id: null, items: own })),
  );
}
