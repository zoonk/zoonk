import { countLessonProgress } from "../_utils/work-progress";
import { type PathStage } from "../path-stage-contract";
import { chapterKey } from "./chapter-turns";
import { type PathItem, isCloser } from "./path-item";
import { findNextItem, isPathLesson, toCloserView } from "./path-stages";

type Row = Pick<PathItem, "kind" | "lessons" | "stageId" | "status">;

type StageState = "current" | "done" | "todo";

/** Up to four lessons from one visit to a chapter, a unit or a topic. */
export type Stage<Item> = {
  /** The fight or the call that comes after it, on a place of its own. */
  closer: Item | null;
  /** Null for a quick explanation, which has no stages, and for lessons just added to the path. */
  id: number | null;
  /** In path order, the skipped ones included. */
  lessons: Item[];
  /** Studied or known. */
  lessonsDone: number;
  lessonsKnown: number;
  lessonsTotal: number;
  /** Null with every lesson skipped, and without an id. */
  number: number | null;
  /** An instrument's set to play, the stage's last row. */
  practice: Item | null;
  state: StageState;
};

export type NumberedStage<Item> = Stage<Item> & { id: number; number: number };

type StageSet<Item> = { closers: Item[]; id: number | null; lessons: Item[] };

function listSets<Item extends Row>(items: readonly Item[]): StageSet<Item>[] {
  const sets: StageSet<Item>[] = [];

  for (const item of items) {
    const last = sets.at(-1);

    if (isCloser(item)) {
      if (last) {
        last.closers.push(item);
      } else {
        sets.push({ closers: [item], id: item.stageId, lessons: [] });
      }
    } else if (last && last.lessons.length > 0 && last.id === item.stageId) {
      last.lessons.push(item);
    } else {
      sets.push({ closers: [], id: item.stageId, lessons: [item] });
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
  const next = findNextItem(items);
  const cursor = { number: 0 };

  return listSets(items).map(({ closers, id, lessons }) => {
    const practice = closers.find((item) => item.kind === "practice") ?? null;
    const { known, studied, total } = countLessonProgress(lessons);
    const numbered = id !== null && lessons.some((item) => isPathLesson(item));

    cursor.number += Number(numbered);

    return {
      closer: closers.find((item) => item.kind !== "practice") ?? null,
      id,
      lessons,
      lessonsDone: known + studied,
      lessonsKnown: known,
      lessonsTotal: total,
      number: numbered ? cursor.number : null,
      practice,
      state: getState({ next, rows: listOwnRows({ lessons, practice }) }),
    };
  });
}

/** Everything a stage holds, without the fight or the call that comes after it. */
export function listOwnRows<Item>({
  lessons,
  practice,
}: Pick<Stage<Item>, "lessons" | "practice">): Item[] {
  return practice ? [...lessons, practice] : lessons;
}

/** Everything a stage holds and what follows it, in path order. */
export function listStageRows<Item>({
  closer,
  ...stage
}: Pick<Stage<Item>, "closer" | "lessons" | "practice">): Item[] {
  return [...listOwnRows(stage), ...(closer ? [closer] : [])];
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
 * a level shares one with the next only when all of it was skipped. Give it the path with its calls
 * still in, or a learner without them would get one group.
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

/** The stage a fight or a call follows, by the number the learner sees. */
export function findClosedStage<Item extends Row & Pick<PathItem, "key">>({
  items,
  key,
}: {
  items: readonly Item[];
  key: string;
}): { isLast: boolean; number: number } | null {
  const stages = listNumberedStages(listStages(items));
  const stage = stages.find(({ closer }) => closer?.key === key);
  return stage ? { isLast: stage === stages.at(-1), number: stage.number } : null;
}

/** The lessons each closer asks about, with the stages they're in. */
export function listCoveredLessons<Item extends Row>(
  items: readonly Item[],
): { closer: Item; lessons: Item[] }[] {
  return listStageGroups(listStages(items)).flatMap(({ closer, stages }) =>
    closer ? [{ closer, lessons: stages.flatMap((stage) => stage.lessons) }] : [],
  );
}

/** The chapters and topics the path gives one stage, a skipped one included, so a skip renames none. */
export function listOneStageChapters(
  stages: readonly Stage<Parameters<typeof chapterKey>[0]>[],
): ReadonlySet<string> {
  const counts = Map.groupBy(
    stages.flatMap(({ lessons: [first] }) => (first ? [chapterKey(first)] : [])),
    (key) => key,
  );

  return new Set([...counts].flatMap(([key, own]) => (own.length === 1 ? [key] : [])));
}

type StageEnd = Pick<PathItem, "id" | "key" | "kind" | "status">;

export function toPathStage({
  closer,
  lessonsDone,
  lessonsTotal,
  number,
  practice,
}: Pick<
  Stage<StageEnd>,
  "closer" | "lessonsDone" | "lessonsTotal" | "number" | "practice"
>): PathStage | null {
  const end = closer ?? practice;

  return number === null
    ? null
    : {
        end: end && isCloser(end) && end.status !== "testedOut" ? toCloserView(end) : null,
        lessonsDone,
        lessonsTotal,
        number,
      };
}
