import { chunk } from "@zoonk/utils/chunk";
import { type ChapterMoves, moveChapters } from "./chapter-moves";
import { type ChapterLesson, type ChapterOrder, chapterKey } from "./chapter-turns";
import { type CutPathStage, type LessonBlock, isReached, keepStages } from "./keep-stages";
import { type Slice, lessonBlocks, runsOf } from "./lesson-blocks";
import { type Closer, type SavedStop, listOpeningChapters } from "./opening-chapters";
import { orderStageChapters } from "./order-stage-chapters";
import { isAllSkipped } from "./path-stages";

const BLOCKS_PER_STAGE = 3;

/** Lessons of one course level, in path order, cut into blocks and the blocks into stages. */
export function cutLevel<Item extends ChapterLesson>(items: Slice<Item>[]): CutPathStage<Item>[] {
  const stages = chunk(lessonBlocks(items), BLOCKS_PER_STAGE);
  const tail = stages.pop();
  const previous = stages.at(-1);

  if (previous && tail?.length === 1) {
    previous.push(...tail);
  } else if (tail) {
    stages.push(tail);
  }

  return stages.map((blocks) => ({
    blocks: blocks.map((lessons) => ({ items: lessons })),
    id: null,
  }));
}

/**
 * A closer is to do while a lesson it covers is, and never asked for when a test found them all
 * known. A practice first placed behind lessons already over is never sent back to. A fight is the
 * stage's proof, so only a test passes it: behind studied lessons it's to do.
 */
function closerStatus({
  kind,
  lessons,
  saved,
}: {
  kind: Closer["kind"];
  lessons: readonly ChapterLesson[];
  saved?: Closer;
}): Closer["status"] {
  if (saved && (saved.started || saved.status === "done" || saved.status === "skipped")) {
    return saved.status;
  }

  if (lessons.some((lesson) => lesson.status === "todo")) {
    return "todo";
  }

  if (!lessons.some((lesson) => lesson.status === "done")) {
    return "testedOut";
  }

  return kind === "boss" ? "todo" : (saved?.status ?? "testedOut");
}

/** Null where the learner skipped what it would ask about and never started it. */
function closerFor({
  block,
  covered,
  kind,
  saved,
  stage,
}: {
  block: LessonBlock<ChapterLesson>;
  covered: readonly ChapterLesson[];
  kind: Closer["kind"];
  saved: Closer | undefined;
  stage: number;
}): Closer | null {
  const first = block.items[0];
  const keep = saved && (saved.started || saved.status !== "todo");

  if (!first || (isAllSkipped(covered) && !keep)) {
    return null;
  }

  const firstLessonKey = keep ? saved.firstLessonKey : first.key;

  return {
    firstLessonKey,
    key: kind === "boss" ? `boss:${stage}` : `${kind}:${firstLessonKey}`,
    kind,
    status: closerStatus({ kind, lessons: covered, saved }),
  };
}

type PathBlock<Item> = {
  items: Slice<Item>[];
  stage: number | null;
  number: number | null;
  closer: Closer | null;
};

function lastBlocks<Item extends ChapterLesson>(stages: CutPathStage<Item>[]) {
  const last = new Map<string, LessonBlock<Item>>();

  for (const { blocks } of stages) {
    for (const block of blocks) {
      const first = block.items[0];

      if (first) {
        last.set(chapterKey(first), block);
      }
    }
  }

  return last;
}

function listSavedFights(saved: readonly SavedStop[]): ReadonlyMap<number | null, Closer> {
  return new Map(
    saved.flatMap((stop) =>
      "firstLessonKey" in stop && stop.kind === "boss" ? [[stop.stage, stop]] : [],
    ),
  );
}

/**
 * A stage's fight covers the whole stage, so a kept stage keeps its result whichever block ends it
 * now. Any other closer belongs to its block.
 */
function findSavedCloser({
  block,
  fights,
  kind,
  stage,
}: {
  block: LessonBlock<ChapterLesson>;
  fights: ReadonlyMap<number | null, Closer>;
  kind: Closer["kind"];
  stage: number | null;
}): Closer | undefined {
  if (kind === "boss" && stage !== null) {
    return fights.get(stage);
  }

  return block.saved?.kind === kind ? block.saved : undefined;
}

type StageInput<Item> = {
  items: readonly Item[];
  /** A company's short plan: one stage, with its fight once, at the end. */
  oneStage?: boolean;
  /** The goal's lesson 1, which the learner may already be playing: it opens the path. */
  openingKey?: string | null;
  saved: readonly SavedStop[];
  prerequisites: ReadonlyMap<string, readonly string[]>;
  order: ChapterOrder;
  maxStage?: number;
  /** The chapters the learner moved, which wait for nothing they build on. */
  chapterMoves?: ChapterMoves;
  studiedSkillIds?: ReadonlySet<string>;
};

/**
 * Its lessons can come after someone started the first, so they join that stage instead of making
 * one more with a fight of its own.
 */
function cutOneStage<Item extends ChapterLesson>({
  id,
  items,
}: {
  id: number | null;
  items: readonly Slice<Item>[];
}): CutPathStage<Item>[] {
  const blocks = lessonBlocks(items).map((lessons) => ({ items: lessons }));
  return blocks.length > 0 ? [{ blocks, id }] : [];
}

function listOpening<Item extends ChapterLesson>({
  first,
  items,
  order,
  saved: { fixed, stops },
}: Pick<StageInput<Item>, "items" | "order"> & {
  first: Item | undefined;
  saved: { fixed: ReadonlySet<number>; stops: readonly SavedStop[] };
}) {
  if (first) {
    return [{ key: chapterKey(first), round: first.round }];
  }

  // Turns between subjects come out the same however far the learner is; following the chapters
  // they began would change whose turn is next.
  return order.kind === "mixed" ? [] : listOpeningChapters({ items, kept: fixed, saved: stops });
}

function orderFromFirst<Item extends ChapterLesson>({
  first,
  items,
  order,
  prerequisites,
  saved,
  studiedSkillIds,
}: Pick<StageInput<Item>, "items" | "order" | "prerequisites" | "studiedSkillIds"> & {
  first: Item | undefined;
  saved: { fixed: ReadonlySet<number>; stops: readonly SavedStop[] };
}): Item[] {
  const opening = listOpening({ first, items, order, saved });
  const rest = items.filter((item) => item !== first);
  const input = { opening, order, prerequisites, studiedSkillIds };

  if (!first) {
    return orderStageChapters({ ...input, items });
  }

  if (order.kind !== "mixed") {
    return [first, ...orderStageChapters({ ...input, items: rest })];
  }

  // It counts in its subject's first block, so the next subject comes right after that block.
  const path = orderStageChapters({
    ...input,
    items: [first, ...rest],
    placed: new Set([first.key]),
  });

  return [first, ...path.filter((item) => item !== first)];
}

function buildStages<Item extends ChapterLesson>({
  chapterMoves,
  items,
  oneStage = false,
  openingKey,
  order,
  prerequisites,
  saved,
  studiedSkillIds,
}: StageInput<Item>) {
  const fixed = new Set(
    saved.flatMap((stop) => (stop.stage !== null && isReached(stop) ? [stop.stage] : [])),
  );

  const first = items.find((item) => item.key === openingKey);
  const ordering = { order, prerequisites, studiedSkillIds };

  const { ahead, items: ordered } = moveChapters({
    chapterMoves,
    items: orderFromFirst({ ...ordering, first, items, saved: { fixed, stops: saved } }),
    started: new Set(saved.flatMap((stop) => (stop.started ? [stop.key] : []))),
  });

  if (oneStage) {
    return cutOneStage({ id: [...fixed][0] ?? null, items: ordered });
  }

  const levels = (rows: readonly Item[]) => runsOf(rows, (item) => item.courseLevel);

  if (fixed.size === 0) {
    return levels(ordered).flatMap((level) => cutLevel(level));
  }

  const sliced = levels(ordered).flatMap((level) => lessonBlocks(level).flat());

  const sections = keepStages({
    ahead,
    fixed,
    items: sliced,
    most: BLOCKS_PER_STAGE + 1,
    opening: ahead.size > 0 ? null : (first?.key ?? null),
    prerequisites,
    saved,
    studiedSkillIds,
  });

  return sections.flatMap(
    ({ items: rows, stage }) => stage ?? levels(rows).flatMap((level) => cutLevel(level)),
  );
}

/**
 * What closes a block: the stage's fight, a unit's call, or an instrument's set to play. Any other
 * block just ends, since its lessons are practice already.
 */
function getCloserKind({
  isStageEnd,
  isUnitEnd,
  order,
}: {
  isStageEnd: boolean;
  isUnitEnd: boolean;
  order: ChapterOrder;
}): Closer["kind"] | null {
  switch (order.kind) {
    case "exam":
    case "mixed":
      return isStageEnd ? "boss" : null;
    case "language":
      return isUnitEnd ? "checkpoint" : null;
    case "learn":
      if (order.plays) {
        return "practice";
      }

      return isStageEnd ? "boss" : null;
    case "explain":
      return null;
    default:
      return order satisfies never;
  }
}

export function cutPathStages<Item extends ChapterLesson>({
  chapterMoves,
  items,
  oneStage,
  openingKey,
  saved,
  prerequisites,
  order,
  maxStage = 0,
  studiedSkillIds,
}: StageInput<Item>): { blocks: PathBlock<Item>[]; maxStage: number } {
  const highest = Math.max(maxStage, ...saved.map((item) => item.stage ?? 0));

  if (order.kind === "explain") {
    const blocks =
      items.length > 0 ? [{ closer: null, items: [...items], number: null, stage: null }] : [];

    return { blocks, maxStage: highest };
  }

  const stages = buildStages({
    chapterMoves,
    items,
    oneStage,
    openingKey,
    order,
    prerequisites,
    saved,
    studiedSkillIds,
  });

  const previous = new Map(saved.map((stop) => [stop.key, stop.stage]));
  const fights = listSavedFights(saved);
  const taken = new Set(stages.map((stage) => stage.id));
  const last = lastBlocks(stages);
  const result: { blocks: PathBlock<Item>[]; maxStage: number } = { blocks: [], maxStage: highest };

  for (const [index, { blocks, id }] of stages.entries()) {
    const old = previous.get(blocks[0]?.items[0]?.key ?? "");
    const stage = id ?? (old && !taken.has(old) ? old : result.maxStage + 1);
    result.maxStage = Math.max(result.maxStage, stage);
    taken.add(stage);

    for (const block of blocks) {
      const first = block.items[0];

      const kind = getCloserKind({
        isStageEnd: block === blocks.at(-1),
        isUnitEnd: first !== undefined && last.get(chapterKey(first)) === block,
        order,
      });

      const closer =
        kind &&
        closerFor({
          block,
          covered: kind === "boss" ? blocks.flatMap((own) => own.items) : block.items,
          kind,
          saved: findSavedCloser({ block, fights, kind, stage: id }),
          stage,
        });

      result.blocks.push({ closer, items: block.items, number: index + 1, stage });
    }
  }

  return result;
}
