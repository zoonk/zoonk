import { type ChapterLesson, chapterKey } from "./chapter-turns";
import { type Slice, runsOf, sliceItems } from "./cut-visits";
import { type CutStage, type PathSection, cutLevels } from "./keep-stages";

/** The stage the learner is in when a change takes its other lessons, and how many it took. */
export type OpenStage = { id: number; room: number };

function countLessons(items: readonly Pick<ChapterLesson, "lessons">[]): number {
  return items.reduce((total, item) => total + (item.lessons ?? 1), 0);
}

/** The next visit's first lessons, never leaving one alone, which would be a stage of its own. */
function takeNext<Item extends ChapterLesson>({
  items,
  room,
}: {
  items: readonly Slice<Item>[];
  room: number;
}): { rest: Slice<Item>[]; taken: Slice<Item>[] } {
  const [visit = [], ...later] = runsOf(items, chapterKey);
  const size = countLessons(visit);
  const slices = sliceItems({ items: visit, sizes: [size === room + 1 ? size : room] }).flat();
  const taken = slices.flatMap(({ set, slice }) => (set === 0 ? [slice] : []));

  return {
    rest: [...slices.flatMap(({ set, slice }) => (set === 0 ? [] : [slice])), ...later.flat()],
    taken,
  };
}

/**
 * The stage the learner is in keeps its size: the lessons that come next take the place of the ones
 * that left, so moving chapters never ends it.
 */
export function fillOpenStage<Item extends ChapterLesson>({
  openStage: { id, room },
  sections,
}: {
  openStage: OpenStage;
  sections: readonly PathSection<Item>[];
}): PathSection<Item>[] {
  const index = sections.findIndex(({ stages }) => stages.at(-1)?.id === id);
  const section = sections[index];
  const next = sections[index + 1];
  const open = section?.stages.at(-1);

  if (!section || !open || !next || next.group) {
    return [...sections];
  }

  const { rest, taken } = takeNext({ items: next.stages.flatMap((stage) => stage.items), room });
  const filled: CutStage<Item> = { id, items: [...open.items, ...taken] };

  return [
    ...sections.slice(0, index),
    { ...section, stages: [...section.stages.slice(0, -1), filled] },
    { group: null, stages: cutLevels(rest, { opens: false }) },
    ...sections.slice(index + 2),
  ];
}
