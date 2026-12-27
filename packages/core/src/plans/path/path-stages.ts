import { type PlanItemStatus } from "@zoonk/db";
import { countLessonProgress } from "../_utils/work-progress";
import { type PathCloser, type PathStage } from "../path-stage-contract";
import { runsOf } from "./lesson-blocks";
import { type CloserKind, type PathItem, getUnitPracticeKey, isCloser } from "./path-item";
import { LEARN_KINDS } from "./plan-item-rules";

type Row = Pick<PathItem, "facts" | "id" | "key" | "kind" | "lessons" | "stage" | "status">;

/** What Today shows at once: a run of lessons, the skipped ones included, up to what closes it. */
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

export function listPathBlocks<Item extends Row>(items: readonly Item[]): PathBlock<Item>[] {
  return runsOf(items, (item) => item.stage).flatMap((rows) => {
    const blocks: PathBlock<Item>[] = [{ closer: null, lessons: [] }];

    for (const item of rows) {
      const open = blocks.at(-1);

      if (open && isCloser(item)) {
        open.closer = item;
        blocks.push({ closer: null, lessons: [] });
      } else {
        open?.lessons.push(item);
      }
    }

    return blocks.filter((block) => block.closer || block.lessons.length > 0);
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
      end: blocks.findLast((block) => block.closer)?.closer ?? null,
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

/**
 * What closes these blocks asks about what the last one taught, or about several together. With the
 * last one skipped whole and one other kept, that one's own practice already asks about it.
 */
export function hasMoreToAsk(blocks: readonly (readonly Pick<PathItem, "status">[])[]): boolean {
  const kept = blocks.filter((lessons) => lessons.some((lesson) => lesson.status !== "skipped"));
  return kept.length > 1 || (kept.length === 1 && kept[0] === blocks.at(-1));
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

/** A unit's closer is its call for a learner who has calls, and a practice for everyone else. */
export function getCloserKind({
  calls,
  kind,
}: {
  calls: boolean;
  kind: CloserKind;
}): PathCloser["kind"] {
  if (kind === "boss") {
    return "trickster";
  }

  return kind === "checkpoint" && calls ? "call" : "practice";
}

/** A unit's closer has a key for its call and one for its practice, so neither tap opens the other. */
export function getCloserKey({
  item,
  kind,
}: {
  item: Pick<PathItem, "facts" | "key" | "kind">;
  kind: PathCloser["kind"];
}): { key: string; practiceKey: string | null } {
  if (item.kind !== "checkpoint") {
    return { key: item.key, practiceKey: null };
  }

  const practiceKey = getUnitPracticeKey(item.facts?.firstLessonKey ?? "");
  return kind === "call" ? { key: item.key, practiceKey } : { key: practiceKey, practiceKey: null };
}

export function toCloserView({
  calls,
  item,
}: {
  calls: boolean;
  item: Pick<PathItem, "facts" | "id" | "key" | "status"> & { kind: CloserKind };
}): PathCloser {
  const kind = getCloserKind({ calls, kind: item.kind });

  return {
    kind,
    planItemId: item.id,
    state: CLOSER_STATES[item.status],
    stopKey: getCloserKey({ item, kind }).key,
  };
}

export function toPathStage({
  calls,
  stage: { end, lessonsDone, lessonsTotal, number },
}: {
  calls: boolean;
  stage: PathStageRows<Row>;
}): PathStage | null {
  return number === null
    ? null
    : {
        end:
          end && isCloser(end) && end.status !== "testedOut"
            ? toCloserView({ calls, item: end })
            : null,
        lessonsDone,
        lessonsTotal,
        number,
      };
}
