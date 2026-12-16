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

export function findChapterInHand(saved: readonly SavedStop[]) {
  const next = saved.find((item) => item.status === "todo");

  if (!next || "firstLessonKey" in next) {
    return null;
  }

  const key = chapterKey(next);

  const started = saved.some(
    (item) =>
      !("firstLessonKey" in item) &&
      item.round === next.round &&
      chapterKey(item) === key &&
      (item.started || isWorkFinished(item.status)),
  );

  return started ? { key, round: next.round } : null;
}
