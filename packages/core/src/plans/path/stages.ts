import { countLessonProgress } from "../_utils/work-progress";
import { chapterKey } from "./chapter-turns";
import { runsOf } from "./lesson-blocks";
import { type PathItem } from "./path-item";
import { type PathBlock, findNextItem, isPathLesson, listPathBlocks } from "./path-stages";

type Row = Pick<
  PathItem,
  | "chapterId"
  | "facts"
  | "id"
  | "key"
  | "kind"
  | "lessons"
  | "skillId"
  | "stage"
  | "stageId"
  | "status"
>;

type StageState = "current" | "done" | "todo";

/** Up to four lessons from one visit to a chapter, a unit or a topic. */
export type Stage<Item> = {
  /** The fight or the call that comes after it, on a place of its own. */
  closer: Item | null;
  /** Null for a quick explanation, which has no stages. */
  id: number | null;
  /** In path order, the skipped ones included. */
  lessons: Item[];
  lessonsDone: number;
  lessonsTotal: number;
  /** Null with every lesson skipped, and for a quick explanation. */
  number: number | null;
  /** An instrument's set to play, the stage's last row. */
  practice: Item | null;
  state: StageState;
};

export type NumberedStage<Item> = Stage<Item> & { id: number; number: number };

function isPractice(item: Pick<PathItem, "kind">): boolean {
  return item.kind === "practice";
}

/**
 * An old stage's fight is named by the stage's id, so the set it follows keeps that id, and without
 * a fight the last set does. The others take ids no stage has had.
 */
function listStageIds<Item extends Row>(blocks: readonly PathBlock<Item>[]): (number | null)[] {
  const rows = blocks.flatMap((block) => block.lessons);
  const cursor = { id: Math.max(0, ...rows.flatMap((row) => [row.stage ?? 0, row.stageId ?? 0])) };

  return runsOf(blocks, ({ lessons }) => lessons[0]?.stage).flatMap((run) => {
    const fight = run.findLast(({ closer }) => closer?.kind === "boss");
    const keeper = fight ?? run.at(-1);

    return run.map((block) => {
      const [first] = block.lessons;

      if (block.lessons.every((item) => item.stageId !== null)) {
        return first?.stageId ?? null;
      }

      if (block === keeper || !first || first.stage === null) {
        return first?.stage ?? null;
      }

      cursor.id += 1;
      return cursor.id;
    });
  });
}

/** What closes a set twice, such as an instrument's practice and its stage's fight, is one stage. */
function joinClosers<Item extends Row>(blocks: readonly PathBlock<Item>[]) {
  const sets: { closers: Item[]; lessons: Item[] }[] = [];

  for (const { closer, lessons } of blocks) {
    const last = sets.at(-1);

    if (lessons.length > 0) {
      sets.push({ closers: closer ? [closer] : [], lessons });
    } else if (last && closer) {
      last.closers.push(closer);
    }
  }

  return sets;
}

function getState<Item extends Row>({
  next,
  rows,
}: {
  next: Item | undefined;
  rows: readonly Item[];
}): StageState {
  if (rows.some((item) => item === next)) {
    return "current";
  }

  return rows.some((item) => item.status === "todo") ? "todo" : "done";
}

/** A path's stages in order, as its saved rows say. */
export function listStages<Item extends Row>(items: readonly Item[]): Stage<Item>[] {
  const blocks = listPathBlocks(items).filter(
    ({ closer, lessons }) => closer !== null || lessons.length > 0,
  );

  const taught = blocks.filter(({ lessons }) => lessons.length > 0);
  const ids = listStageIds(taught);
  const next = findNextItem(items);
  const cursor = { number: 0 };

  return joinClosers(blocks).map(({ closers, lessons }, index) => {
    const id = ids[index] ?? null;
    const practice = closers.find((item) => isPractice(item)) ?? null;
    const { known, studied, total } = countLessonProgress(lessons);
    const numbered = id !== null && lessons.some((item) => isPathLesson(item));

    cursor.number += Number(numbered);

    return {
      closer: closers.find((item) => !isPractice(item)) ?? null,
      id,
      lessons,
      lessonsDone: known + studied,
      lessonsTotal: total,
      number: numbered ? cursor.number : null,
      practice,
      state: getState({ next, rows: practice ? [...lessons, practice] : lessons }),
    };
  });
}

/**
 * The stages the road shows. A closer after a stage the learner skipped whole still has the lessons
 * before it to ask about, so it follows the stage before.
 */
export function listNumberedStages<Item extends Row>(
  stages: readonly Stage<Item>[],
): NumberedStage<Item>[] {
  const numbered: NumberedStage<Item>[] = [];

  for (const stage of stages) {
    const { id, number } = stage;
    const last = numbered.at(-1);

    if (id !== null && number !== null) {
      numbered.push({ ...stage, id, number });
    } else if (last && stage.closer) {
      last.closer ??= stage.closer;
    }
  }

  return numbered;
}

export type StageGroup<Item> = { closer: Item | null; stages: Stage<Item>[] };

/**
 * What each closer covers: the stages since the one before it. A course level ends in a closer, so
 * a level never shares one with the next. Give it the path with its calls still in, or a learner
 * without them would get one group.
 */
export function listStageGroups<Item extends Row>(
  stages: readonly Stage<Item>[],
): StageGroup<Item>[] {
  const groups: StageGroup<Item>[] = [];

  for (const stage of stages) {
    const last = groups.at(-1);
    const closer = stage.closer ?? stage.practice;

    if (last && last.closer === null) {
      last.stages.push(stage);
      last.closer = closer;
    } else {
      groups.push({ closer, stages: [stage] });
    }
  }

  return groups;
}

/** The chapters and topics the path gives one stage, a skipped one included, so a skip renames none. */
export function listOneStageChapters(stages: readonly Stage<Row>[]): ReadonlySet<string> {
  const counts = Map.groupBy(
    stages.flatMap(({ lessons: [first] }) => (first ? [chapterKey(first)] : [])),
    (key) => key,
  );

  return new Set([...counts].flatMap(([key, own]) => (own.length === 1 ? [key] : [])));
}
