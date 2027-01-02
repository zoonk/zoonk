import { type TransactionClient } from "@zoonk/db";
import "server-only";
import { type LessonIcon } from "../../library/icons/lesson-icon-contract";
import { loadLessonCovers } from "../../library/lessons/lesson-covers";

/** By a lesson's id, or the first of several that has one: a new version, then the lesson it takes the place of. */
export async function readLessonPictures(
  lessonIds: readonly string[],
  client?: TransactionClient,
): Promise<(...ids: string[]) => LessonIcon | null> {
  const covers = await loadLessonCovers({ client, lessonIds });

  return function findPicture(...ids) {
    return ids.flatMap((id) => covers.get(id)?.picture ?? [])[0] ?? null;
  };
}
