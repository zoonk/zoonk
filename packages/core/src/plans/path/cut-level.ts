import { chunk } from "@zoonk/utils/chunk";
import { type ChapterLesson } from "./chapter-turns";
import { type CutPathStage } from "./keep-stages";
import { type Slice, lessonBlocks, runsOf } from "./lesson-blocks";

export const BLOCKS_PER_STAGE = 3;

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

/** The stage the learner is in goes on with the lessons after it, up to a stage's size. */
export function fillStage<Item extends ChapterLesson>({
  items,
  stage,
}: {
  items: Slice<Item>[];
  stage: CutPathStage<Item>;
}): CutPathStage<Item>[] {
  const [level = [], ...later] = runsOf(items, (item) => item.courseLevel);
  const blocks = lessonBlocks(level).map((lessons) => ({ items: lessons }));
  const room = Math.max(0, BLOCKS_PER_STAGE - stage.blocks.length);

  // A block left alone would be a stage of its own.
  const taken = blocks.length === room + 1 ? blocks.length : room;

  return [
    { ...stage, blocks: [...stage.blocks, ...blocks.slice(0, taken)] },
    ...cutLevel(blocks.slice(taken).flatMap((block) => block.items)),
    ...later.flatMap((rows) => cutLevel(rows)),
  ];
}
