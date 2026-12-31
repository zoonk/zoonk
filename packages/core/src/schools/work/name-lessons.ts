import "server-only";
import { getLessonNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { type LessonIcon } from "../../library/icons/lesson-icon-contract";
import { listLessonPictures } from "../../library/lessons/list-lesson-pictures";

/** What has no title of its own goes by its lesson's, and what gives a lesson shows its picture. */
export async function nameLessons<
  Given extends { lessonId: string | null; picture: LessonIcon | null; title: string | null },
>(given: readonly Given[]): Promise<Given[]> {
  const unnamed = given.filter(({ title }) => !title);

  const [lessons, pictures] = await Promise.all([
    getLessonNameRows(toIdKey(unnamed.map(({ lessonId }) => lessonId))),
    listLessonPictures(toIdKey(given.map(({ lessonId }) => lessonId))),
  ]);

  const titles = new Map(lessons.map(({ id, title }) => [id, title]));

  return given.map((one) => ({
    ...one,
    picture: pictures.get(one.lessonId ?? "") ?? null,
    title: one.title || (titles.get(one.lessonId ?? "") ?? one.title),
  }));
}
