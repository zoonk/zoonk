import { isWorkFinished } from "../_utils/work-progress";
import { type ChapterLesson, chapterKey } from "./chapter-turns";

export type SavedStop = Omit<ChapterLesson, "lessons"> & {
  level: number | null;
  started?: boolean;
};

export function findChapterInHand(saved: readonly SavedStop[]) {
  const next = saved.find((item) => item.status === "todo");

  if (!next) {
    return null;
  }

  const key = chapterKey(next);

  const started = saved.some(
    (item) =>
      item.phase === next.phase &&
      chapterKey(item) === key &&
      (item.started || isWorkFinished(item.status)),
  );

  return started ? { key, phase: next.phase } : null;
}
