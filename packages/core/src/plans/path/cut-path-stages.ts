import { chunk } from "@zoonk/utils/chunk";
import { type Closer, type SavedStop, findChapterInHand } from "./chapter-in-hand";
import { type ChapterLesson, type ChapterOrder, chapterKey } from "./chapter-turns";
import { type LessonBlock, type Stage, keepStages } from "./keep-stages";
import { type Slice, lessonBlocks, runsOf } from "./lesson-blocks";
import { orderStageChapters } from "./order-stage-chapters";

const BLOCKS_PER_STAGE = 3;

function cutLevel<Item extends ChapterLesson>(items: Slice<Item>[]): Stage<Item>[] {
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

function closerFor({
  block,
  kind,
  stage,
}: {
  block: LessonBlock<ChapterLesson>;
  kind: Closer["kind"];
  stage: number;
}): Closer | null {
  const saved = block.saved;
  const first = block.items[0];

  if (
    !first ||
    (block.items.every((item) => item.status === "skipped") &&
      !saved?.started &&
      (!saved || saved.status === "todo"))
  ) {
    return null;
  }

  const previous = saved?.kind === kind ? saved : undefined;
  const keep = previous && (previous.started || previous.status !== "todo");
  const firstLessonKey = keep ? previous.firstLessonKey : first.key;
  const key = kind === "boss" ? `boss:${stage}` : `${kind}:${firstLessonKey}`;

  const status =
    previous?.status ?? (block.items.some((item) => item.status === "todo") ? "todo" : "testedOut");

  return { firstLessonKey, key, kind, status };
}

type PathBlock<Item> = {
  items: Slice<Item>[];
  stage: number | null;
  number: number | null;
  closer: Closer | null;
};

function lastBlocks<Item extends ChapterLesson>(stages: Stage<Item>[]) {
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

type StageInput<Item> = {
  items: readonly Item[];
  saved: readonly SavedStop[];
  prerequisites: ReadonlyMap<string, readonly string[]>;
  order: ChapterOrder;
  maxStage?: number;
};

function buildStages<Item extends ChapterLesson>({
  items,
  order,
  prerequisites,
  saved,
}: StageInput<Item>) {
  const fixed = new Set(
    saved.flatMap((stop) =>
      stop.stage !== null && (stop.started || stop.status !== "todo") ? [stop.stage] : [],
    ),
  );

  const next = saved.find((stop) => stop.status === "todo");
  const inHand = fixed.has(next?.stage ?? -1) ? null : findChapterInHand(saved);
  const ordered = orderStageChapters({ inHand, items, order, prerequisites });
  const levels = (rows: readonly Item[]) => runsOf(rows, (item) => item.courseLevel);

  if (fixed.size === 0) {
    return levels(ordered).flatMap((level) => cutLevel(level));
  }

  const sliced = levels(ordered).flatMap((level) => lessonBlocks(level).flat());
  const sections = keepStages({ fixed, items: sliced, prerequisites, saved });

  return sections.flatMap(
    ({ items: rows, stage }) => stage ?? levels(rows).flatMap((level) => cutLevel(level)),
  );
}

export function cutPathStages<Item extends ChapterLesson>({
  items,
  saved,
  prerequisites,
  order,
  maxStage = 0,
}: StageInput<Item>): { blocks: PathBlock<Item>[]; maxStage: number } {
  const highest = Math.max(maxStage, ...saved.map((item) => item.stage ?? 0));

  if (order.kind === "explain") {
    const blocks =
      items.length > 0 ? [{ closer: null, items: [...items], number: null, stage: null }] : [];

    return { blocks, maxStage: highest };
  }

  const stages = buildStages({ items, order, prerequisites, saved });
  const previous = new Map(saved.map((stop) => [stop.key, stop.stage]));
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
      const closer = closerFor({ block, kind, stage });
      result.blocks.push({ closer, items: block.items, number: index + 1, stage });
    }
  }

  return result;
}
