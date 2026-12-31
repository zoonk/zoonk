import "server-only";
import { getLessonNameRows } from "../../library/_utils/shared-rows";
import { listLessonPictures } from "../../library/lessons/list-lesson-pictures";
import { isSharedLesson, readLessonStage } from "../../library/lessons/read-lesson-stage";
import { isOldEnough } from "./old-enough";

/** Only what `giveWork` would take: a lesson someone keeps to themselves has no name here. */
export async function findLessonToGive({
  age,
  lessonId,
  ownLessonIds,
}: {
  age: number;
  lessonId: string;
  ownLessonIds: readonly string[];
}) {
  const [isShared, stage] = await Promise.all([
    isSharedLesson(lessonId),
    readLessonStage(lessonId),
  ]);

  if (!(isShared || ownLessonIds.includes(lessonId)) || !isOldEnough({ age, stage })) {
    return null;
  }

  const [[lesson], pictures] = await Promise.all([
    getLessonNameRows([lessonId]),
    listLessonPictures([lessonId]),
  ]);

  return lesson ? { ...lesson, picture: pictures.get(lessonId) ?? null, stage } : null;
}
