import "server-only";
import { getLessonNameRows, toIdKey } from "../../library/_utils/shared-rows";

/** What has no title of its own goes by its lesson's. */
export async function nameLessons<Given extends { lessonId: string | null; title: string | null }>(
  given: readonly Given[],
): Promise<Given[]> {
  const unnamed = given.filter(({ title }) => !title);
  const lessons = await getLessonNameRows(toIdKey(unnamed.map(({ lessonId }) => lessonId)));
  const titles = new Map(lessons.map(({ id, title }) => [id, title]));

  return given.map((one) => ({
    ...one,
    title: one.title || (titles.get(one.lessonId ?? "") ?? one.title),
  }));
}
