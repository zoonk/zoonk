import { type PlanItemStatus } from "@zoonk/db";
import { countLessonProgress } from "../_utils/work-progress";
import { type PathCloser, type PathStage } from "../path-stage-contract";
import { listRowBlocks, runsOf } from "./lesson-blocks";
import { type CloserKind, type PathItem, isCloser } from "./path-item";
import { LEARN_KINDS } from "./plan-item-rules";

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

/** What Today shows at once: a set of lessons, the skipped ones included, and what closes it. */
export type PathBlock<Item> = { closer: Item | null; lessons: Item[] };

export type PathStageRows<Item> = {
  blocks: PathBlock<Item>[];
  complete: boolean;
  end: Item | null;
  id: number | null;
  items: Item[];
  lessonsDone: number;
  lessonsKnown: number;
  lessonsTotal: number;
  /** Null for a stage with no lesson left in it, and for a plan with no stages. */
  number: number | null;
};

export function isPathLesson(item: Pick<PathItem, "kind" | "status">): boolean {
  return LEARN_KINDS.has(item.kind) && item.status !== "skipped";
}

/** Rows the release before `stage_id` wrote have none, so their sets are worked out as it did. */
function listSets<Item extends Row>(lessons: readonly Item[]): Item[][] {
  if (lessons.every((item) => item.stageId !== null)) {
    return runsOf(lessons, (item) => item.stageId);
  }

  return lessons[0]?.stage === null ? [[...lessons]] : listRowBlocks(lessons);
}

function toBlocks<Item extends Row>(lessons: readonly Item[]): PathBlock<Item>[] {
  return listSets(lessons).map((set) => ({ closer: null, lessons: set }));
}

export function listPathBlocks<Item extends Row>(items: readonly Item[]): PathBlock<Item>[] {
  return runsOf(items, (item) => item.stage).flatMap((rows) => {
    const blocks: PathBlock<Item>[] = [];
    const open: Item[] = [];

    for (const item of rows) {
      if (isCloser(item)) {
        const own = toBlocks(open.splice(0));
        blocks.push(...own.slice(0, -1), { closer: item, lessons: own.at(-1)?.lessons ?? [] });
      } else {
        open.push(item);
      }
    }

    return open.length > 0 ? [...blocks, ...toBlocks(open)] : blocks;
  });
}

export function listPathStages<Item extends Row>(items: readonly Item[]): PathStageRows<Item>[] {
  const cursor = { number: 0 };

  return runsOf(items, (item) => item.stage).map((rows) => {
    const blocks = listPathBlocks(rows);
    const lessons = rows.filter((item) => isPathLesson(item));
    const { known, studied, total } = countLessonProgress(lessons);
    const id = rows[0]?.stage ?? null;
    const numbered = id !== null && lessons.length > 0;

    cursor.number += Number(numbered);

    return {
      blocks,
      complete: lessons.length > 0 && rows.every((item) => item.status !== "todo"),
      end:
        blocks.findLast(
          ({ closer, lessons: own }) => closer ?? own.some((item) => isPathLesson(item)),
        )?.closer ?? null,
      id,
      items: rows,
      lessonsDone: known + studied,
      lessonsKnown: known,
      lessonsTotal: total,
      number: numbered ? cursor.number : null,
    };
  });
}

/** The first thing left to do on a path: what Today, the Plan and Continue all name. */
export function findNextItem<Item extends Pick<PathItem, "status">>(
  items: readonly Item[],
): Item | undefined {
  return items.find((item) => item.status === "todo");
}

/** With every lesson it covers skipped, a stop that closes them has nothing to ask about. */
export function isAllSkipped(lessons: readonly Pick<PathItem, "status">[]): boolean {
  return lessons.every((lesson) => lesson.status === "skipped");
}

/** A plan keeps at least one lesson, so its only one left can't be skipped. */
export function isOnlyPathLesson({
  item,
  items,
}: {
  item: Pick<PathItem, "key" | "kind" | "status">;
  items: readonly Pick<PathItem, "key" | "kind" | "status">[];
}): boolean {
  return isPathLesson(item) && items.every((row) => !isPathLesson(row) || row.key === item.key);
}

/** A goal is finished once nothing on its path is left to do, won or not. */
export function isPathFinished(items: readonly Pick<PathItem, "kind" | "status">[]): boolean {
  return items.some((item) => isPathLesson(item)) && !findNextItem(items);
}

const CLOSER_STATES: Record<PlanItemStatus, PathCloser["state"]> = {
  done: "done",
  skipped: "skipped",
  testedOut: "done",
  todo: "todo",
};

const CLOSER_VIEWS: Record<CloserKind, PathCloser["kind"]> = {
  boss: "trickster",
  checkpoint: "call",
  practice: "practice",
};

export function getCloserKind(kind: CloserKind): PathCloser["kind"] {
  return CLOSER_VIEWS[kind];
}

export function toCloserView(
  item: Pick<PathItem, "id" | "key" | "status"> & { kind: CloserKind },
): PathCloser {
  return {
    kind: getCloserKind(item.kind),
    planItemId: item.id,
    state: CLOSER_STATES[item.status],
    stopKey: item.key,
  };
}

export function toPathStage({
  end,
  lessonsDone,
  lessonsTotal,
  number,
}: Pick<PathStageRows<Row>, "end" | "lessonsDone" | "lessonsTotal" | "number">): PathStage | null {
  return number === null
    ? null
    : {
        end: end && isCloser(end) && end.status !== "testedOut" ? toCloserView(end) : null,
        lessonsDone,
        lessonsTotal,
        number,
      };
}
