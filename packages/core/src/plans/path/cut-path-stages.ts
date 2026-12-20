import { chunk } from "@zoonk/utils/chunk";
import { type ChapterLesson, type ChapterOrder, chapterKey } from "./chapter-turns";
import { type CutPathStage, type LessonBlock, keepStages } from "./keep-stages";
import { type Slice, lessonBlocks, runsOf } from "./lesson-blocks";
import { type Closer, type SavedStop, listOpeningChapters } from "./opening-chapters";
import { orderStageChapters } from "./order-stage-chapters";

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

/** Null where the learner skipped every lesson it covers and never started it. */
function closerFor({
  block,
  kind,
  lessons,
  saved,
  stage,
}: {
  block: LessonBlock<ChapterLesson>;
  kind: Closer["kind"];
  lessons: readonly ChapterLesson[];
  saved: Closer | undefined;
  stage: number;
}): Closer | null {
  const first = block.items[0];
  const keep = saved && (saved.started || saved.status !== "todo");

  if (!first || (lessons.every((lesson) => lesson.status === "skipped") && !keep)) {
    return null;
  }

  const firstLessonKey = keep ? saved.firstLessonKey : first.key;

  return {
    firstLessonKey,
    key: kind === "boss" ? `boss:${stage}` : `${kind}:${firstLessonKey}`,
    kind,
    status: closerStatus({ kind, lessons, saved }),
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
  /** The goal's lesson 1, which the learner may already be playing: it opens the path. */
  openingKey?: string | null;
  saved: readonly SavedStop[];
  prerequisites: ReadonlyMap<string, readonly string[]>;
  order: ChapterOrder;
  maxStage?: number;
  studiedSkillIds?: ReadonlySet<string>;
};

function buildStages<Item extends ChapterLesson>({
  items,
  openingKey,
  order,
  prerequisites,
  saved,
  studiedSkillIds,
}: StageInput<Item>) {
  const fixed = new Set(
    saved.flatMap((stop) =>
      stop.stage !== null && (stop.started || stop.status === "done" || stop.status === "skipped")
        ? [stop.stage]
        : [],
    ),
  );

  const first = items.find((item) => item.key === openingKey);
  const rest = first ? items.filter((item) => item !== first) : items;

  const active = saved.flatMap((stop) =>
    stop.started ? ["firstLessonKey" in stop ? stop.firstLessonKey : stop.key] : [],
  );

  const taking = first ?? items.find((item) => active.includes(item.key));

  const opening = [
    ...(taking ? [{ key: chapterKey(taking), round: taking.round }] : []),
    ...listOpeningChapters({ items, kept: fixed, saved }),
  ];

  const ordered = [
    ...(first ? [first] : []),
    ...orderStageChapters({ items: rest, opening, order, prerequisites, studiedSkillIds }),
  ];

  const levels = (rows: readonly Item[]) => runsOf(rows, (item) => item.courseLevel);

  if (fixed.size === 0) {
    return levels(ordered).flatMap((level) => cutLevel(level));
  }

  const sliced = levels(ordered).flatMap((level) => lessonBlocks(level).flat());
  const keys = new Set(sliced.map((item) => item.key));

  const sections = keepStages({
    current: first?.key ?? active.find((key) => keys.has(key)) ?? null,
    fixed,
    items: sliced,
    most: BLOCKS_PER_STAGE + 1,
    prerequisites,
    saved,
    studiedSkillIds,
  });

  return sections.flatMap(
    ({ items: rows, stage }) => stage ?? levels(rows).flatMap((level) => cutLevel(level)),
  );
}

export function cutPathStages<Item extends ChapterLesson>({
  items,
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

  const stages = buildStages({ items, openingKey, order, prerequisites, saved, studiedSkillIds });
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
      const unitEnd = first && last.get(chapterKey(first)) === block;
      const fight = order.kind !== "language" && block === blocks.at(-1);
      const unitCloser = order.kind === "language" && unitEnd ? "checkpoint" : "practice";
      const kind = fight ? "boss" : unitCloser;
      const lessons = fight ? blocks.flatMap((own) => own.items) : block.items;
      const savedCloser = findSavedCloser({ block, fights, kind, stage: id });
      const closer = closerFor({ block, kind, lessons, saved: savedCloser, stage });
      result.blocks.push({ closer, items: block.items, number: index + 1, stage });
    }
  }

  return result;
}
