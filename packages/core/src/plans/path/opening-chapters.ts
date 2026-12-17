import { isWorkFinished } from "../_utils/work-progress";
import { type ChapterLesson, chapterKey } from "./chapter-turns";

export type SavedLesson = ChapterLesson & { kind?: "lesson"; offset?: number };

export type Closer = {
  started?: boolean;
  kind: "practice" | "checkpoint" | "boss";
  firstLessonKey: string;
  key: string;
  status: ChapterLesson["status"];
};

export type SavedStop = (SavedLesson | Closer) & { stage: number | null; started?: boolean };

function visitKey(item: Pick<SavedLesson, "chapterId" | "key" | "round" | "skillId">): string {
  return `${item.round}:${chapterKey(item)}`;
}

/**
 * The chapters a path opens with, in their saved order: each one the learner has begun or a kept
 * stage holds, up to the first that's neither. A lesson finished further down moves nothing. A new
 * path opens with every chapter the learner had begun before it.
 */
export function listOpeningChapters({
  items = [],
  kept = new Set(),
  saved,
}: {
  items?: readonly ChapterLesson[];
  kept?: ReadonlySet<number>;
  saved: readonly SavedStop[];
}): { key: string; round: number }[] {
  const lessons = saved.flatMap((item) => ("firstLessonKey" in item ? [] : [item]));

  const begun = new Set(
    lessons
      .filter((item) => item.started || isWorkFinished(item.status))
      .map((item) => visitKey(item)),
  );

  const end = lessons.findIndex(
    (item) => !begun.has(visitKey(item)) && !(item.stage !== null && kept.has(item.stage)),
  );

  const opened = end === -1 ? lessons : lessons.slice(0, end);

  const opening = saved.length > 0 ? opened : items.filter((item) => isWorkFinished(item.status));

  return [...new Map(opening.map((item) => [visitKey(item), item])).values()].map((item) => ({
    key: chapterKey(item),
    round: item.round,
  }));
}
