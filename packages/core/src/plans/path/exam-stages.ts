import { type ChapterMoves, createMoveMatch } from "./chapter-moves";
import { type ChapterLesson } from "./chapter-turns";
import { type Slice, countLessons, cutVisits, joinSlices, sliceItems } from "./cut-visits";
import { type ExamOrder } from "./exam-order";
import { orderVisits, visitRoom } from "./exam-visits";
import { type OpenStage, takeNext } from "./fill-open-stage";
import { type CutStage, type PathSection } from "./keep-stages";
import { getLessonKey } from "./plan-units";
import { type SavedGroup, type SavedStage, isKnownStage, isReached } from "./saved-groups";
import { type SkillLessonOrders } from "./topic-lessons";

type Lessons<Item> = Map<string, Slice<Item>[]>;

const topicOf = (item: Pick<ChapterLesson, "key" | "skillId">) => item.skillId ?? item.key;

function countByTopic<Item extends ChapterLesson>(items: readonly Item[]): Map<string, number> {
  return new Map(
    [...Map.groupBy(items, topicOf)].map(([topic, own]) => [topic, countLessons(own)]),
  );
}

/** Each topic's lessons, the ones it needs most first, then what nobody has written yet. */
function listByTopic<Item extends ChapterLesson>({
  items,
  orders,
}: {
  items: readonly Slice<Item>[];
  orders: SkillLessonOrders;
}): Lessons<Item> {
  return new Map(
    [...Map.groupBy(items, topicOf)].map(([topic, own]) => {
      const places = new Map(
        orders.get(topic)?.map((lessonId, place) => [getLessonKey(lessonId), place]),
      );

      const placeOf = ({ key, lessons }: Item) =>
        lessons === null ? (places.get(key) ?? places.size) : Number.MAX_SAFE_INTEGER;

      return [topic, own.toSorted((a, b) => placeOf(a) - placeOf(b))];
    }),
  );
}

/** A fight that began, or that the learner has reached, keeps the stages it's about. */
function keepsGroup({ closer, stages }: SavedGroup): boolean {
  const isOver = stages.every(({ items }) => items.every(({ status }) => status !== "todo"));
  return closer !== null && (isReached(closer) || isOver);
}

function isTouched({ items }: SavedStage): boolean {
  return items.some((item) => item.started || item.status === "done");
}

const hasTodo = ({ items }: { items: readonly ChapterLesson[] }) =>
  items.some(({ status }) => status === "todo");

/** What the learner skipped as known before their next lesson: it stays where they passed it. */
function listPassed(groups: readonly SavedGroup[]): ReadonlySet<SavedStage> {
  const stages = groups.flatMap((group) => group.stages);
  const next = stages.findIndex((stage) => hasTodo(stage));
  const behind = next === -1 ? stages : stages.slice(0, next);

  return new Set(behind.filter((stage) => isKnownStage(stage)));
}

/**
 * The stage after the ones begun. Learn has shown it and its lessons are written, so new answers
 * change what comes after it, and only the learner's own move takes it from there.
 */
function findShownStage({
  asked,
  groups,
  moves = [],
}: {
  asked: ReadonlySet<string>;
  groups: readonly SavedGroup[];
  moves?: ChapterMoves["moves"];
}): SavedStage | undefined {
  const stages = groups.flatMap((group) => group.stages);
  const takes = createMoveMatch(moves);

  const shown = stages.some((stage) => isTouched(stage))
    ? stages.find((stage) => !isTouched(stage) && hasTodo(stage))
    : undefined;

  const isMoved = shown?.items.some(
    (item) => asked.has(item.key) || moves.some((move) => takes(move, item)),
  );

  return isMoved ? undefined : shown;
}

/**
 * What the stages that stay hold now: a row saved for lessons nobody had written takes the topic's
 * first ones, which leave `free`. One not begun holds a single visit, so a topic added back comes
 * back as it left.
 */
function holdStages<Item extends ChapterLesson>({
  free,
  items,
  stages,
}: {
  free: Lessons<Item>;
  items: readonly Slice<Item>[];
  stages: readonly SavedStage[];
}): CutStage<Item>[] {
  const byKey = new Map(items.map((item) => [item.key, item]));
  const lessons = countByTopic(items);

  const cutTo = ({
    items: own,
    size,
    topic,
  }: {
    items: readonly Slice<Item>[];
    size: number;
    topic: string;
  }): Slice<Item>[] => {
    const slices = sliceItems({ items: own, sizes: [size] }).flat();

    free.set(
      topic,
      slices.flatMap(({ set, slice }) => (set === 0 ? [] : [slice])),
    );

    return slices.flatMap(({ set, slice }) => (set === 0 ? [slice] : []));
  };

  const fill = (row: ChapterLesson): Slice<Item>[] => {
    const item = byKey.get(row.key);

    if (item || row.lessons === null) {
      return item ? [item] : [];
    }

    const topic = topicOf(row);
    return cutTo({ items: free.get(topic) ?? [], size: row.lessons, topic });
  };

  return stages.map((stage) => {
    const { id } = stage;
    const own = stage.items.flatMap((row) => fill(row));
    const [first] = own;

    if (!first || isTouched(stage) || !hasTodo({ items: own })) {
      return { id, items: own };
    }

    const topic = topicOf(first);
    const whole = [...own, ...(free.get(topic) ?? [])];
    const left = countLessons(whole);
    const room = visitRoom({ left, studied: (lessons.get(topic) ?? 0) - left });

    return {
      id,
      items: countLessons(own) > room ? cutTo({ items: whole, size: room, topic }) : own,
    };
  });
}

/**
 * A topic the learner knows is one stage, however many lessons it has, since nobody studies them:
 * the one they passed it on, or a new one right behind them.
 */
function placeKnown<Item extends ChapterLesson>({
  begun,
  known,
}: {
  begun: CutStage<Item>[];
  known: readonly Slice<Item>[];
}): CutStage<Item>[] {
  const topics = Map.groupBy(known, topicOf);

  const stages = begun.map((stage) => {
    const [first] = stage.items;
    const rest = first && isKnownStage(stage) ? (topics.get(topicOf(first)) ?? []) : [];

    if (!first || rest.length === 0) {
      return stage;
    }

    topics.delete(topicOf(first));
    return { ...stage, items: joinSlices([...stage.items, ...rest]) };
  });

  const open = stages.findIndex((stage) => hasTodo(stage));

  return stages.toSpliced(
    open === -1 ? stages.length : open,
    0,
    ...[...topics.values()].map((items) => ({ id: null, items: joinSlices(items) })),
  );
}

/** The stage the learner is in keeps its size when a chapter they asked for takes its other lessons. */
function fillOpenStage<Item extends ChapterLesson>({
  begun,
  openStage,
  todo,
}: {
  begun: CutStage<Item>[];
  openStage: OpenStage | null;
  todo: CutStage<Item>[];
}): { begun: CutStage<Item>[]; todo: CutStage<Item>[] } {
  const open = begun.at(-1);
  const [next, ...later] = todo;

  if (!openStage || !next || open?.id !== openStage.id) {
    return { begun, todo };
  }

  const { rest, taken } = takeNext({ items: next.items, room: openStage.room });

  return {
    begun: [...begun.slice(0, -1), { id: open.id, items: [...open.items, ...taken] }],
    todo: [...(rest.length > 0 ? [{ id: null, items: rest }] : []), ...later],
  };
}

/** The lessons the learner asked for next or put off, in the order they asked, and everything else. */
function takeAsked<Item extends ChapterLesson>({
  asked,
  free,
  moves = [],
}: {
  asked: ReadonlySet<string>;
  free: Lessons<Item>;
  moves?: ChapterMoves["moves"];
}) {
  const takes = createMoveMatch(moves);
  const items = [...free.values()].flat();

  const listMoved = (to: "later" | "next") =>
    moves.flatMap((move) => (move.to === to ? items.filter((item) => takes(move, item)) : []));

  const next = new Set([...listMoved("next"), ...items.filter((item) => asked.has(item.key))]);
  const later = new Set(listMoved("later")).difference(next);
  const moved = next.union(later);

  const rest = new Map(
    [...free].flatMap(([topic, own]) => {
      const left = own.filter((item) => !moved.has(item));
      return left.length > 0 ? [[topic, left] as const] : [];
    }),
  );

  return { later: [...later], next: [...next], rest };
}

function toStages<Item extends ChapterLesson>(items: readonly Slice<Item>[]): CutStage<Item>[] {
  return cutVisits(items).map((own) => ({ id: null, items: own }));
}

/**
 * An exam's path, ordered once and already cut. What the learner began or passed as known stays;
 * everything untouched after it is ordered anew, by what it's worth to them now, and what they
 * skipped waits past the end to be added back.
 */
export function cutExamSections<Item extends ChapterLesson>({
  chapterMoves,
  first,
  groups,
  items,
  openStage = null,
  order: { asked: deeper, lessonOrders, named, proven, topics },
  prerequisites,
}: {
  chapterMoves?: ChapterMoves;
  /** The goal's lesson 1 while it opens the path. */
  first: Item | undefined;
  groups: readonly SavedGroup[];
  items: readonly Slice<Item>[];
  openStage?: OpenStage | null;
  order: ExamOrder;
  prerequisites: ReadonlyMap<string, readonly string[]>;
}): PathSection<Item>[] {
  const shown = findShownStage({ asked: deeper, groups, moves: chapterMoves?.moves });
  const passed = listPassed(groups);

  const kept = groups.map((group) => ({
    group,
    stages: keepsGroup(group)
      ? group.stages
      : group.stages.filter((stage) => isTouched(stage) || passed.has(stage) || stage === shown),
  }));

  const keptKeys = new Set(
    kept.flatMap(({ stages }) => stages.flatMap((stage) => stage.items.map(({ key }) => key))),
  );

  const free = listByTopic({
    items: items.filter((item) => item.status === "todo" && !keptKeys.has(item.key)),
    orders: lessonOrders,
  });

  const held = kept.map(({ group, stages }) => ({
    group,
    stages: holdStages({ free, items, stages }).filter((stage) => stage.items.length > 0),
  }));

  const loose = items.filter((item) => item.status !== "todo" && !keptKeys.has(item.key));
  const studied = loose.filter((item) => item.status === "done");
  const known = loose.filter((item) => item.status === "testedOut");
  const skipped = loose.filter((item) => item.status === "skipped");
  const heldItems = held.flatMap(({ stages }) => stages.flatMap((stage) => stage.items));

  const { later, next, rest } = takeAsked({ asked: deeper, free, moves: chapterMoves?.moves });
  const opening = first && next.length === 0 ? topicOf(first) : null;
  const opened = opening === null ? undefined : rest.get(opening);

  if (opening !== null && first && opened?.includes(first)) {
    rest.set(opening, [first, ...opened.filter((item) => item !== first)]);
  }

  const asked = toStages(next);

  const visits = orderVisits({
    before: [...held.flatMap(({ stages }) => stages), ...asked].flatMap(({ items: rows }) => {
      const own = rows.filter(({ status }) => status === "done" || status === "todo");

      return own
        .slice(0, 1)
        .map((item) => ({
          isDone: own.every(({ status }) => status === "done"),
          lessons: countLessons(own),
          topic: topicOf(item),
        }));
    }),
    lessons: rest,
    named,
    opening: opened?.some((item) => item === first) ? opening : null,
    prerequisites,
    proven,
    studied: countByTopic([...loose, ...heldItems]),
    topics,
  });

  const own = held.flatMap(({ group, stages }) => (keepsGroup(group) ? [] : stages));

  const { begun, todo } = fillOpenStage({
    begun: own.filter(({ id }) => id !== shown?.id),
    openStage,
    todo: [
      ...asked,
      ...own.filter(({ id }) => id === shown?.id),
      ...visits.map((visit) => ({ id: null, items: visit })),
      ...toStages(later),
    ],
  });

  return [
    { group: null, stages: toStages(studied) },
    ...held.filter(({ group }) => keepsGroup(group)),
    { group: { begun: true, closer: null, stages: [] }, stages: placeKnown({ begun, known }) },
    { group: null, stages: todo },
    { group: null, stages: toStages(skipped) },
  ].filter(({ stages }) => stages.length > 0);
}
