import "server-only";
import { type LessonIcon } from "../icons/lesson-icon-contract";
import { loadLessonCovers } from "./lesson-covers";
import { sortByTeaching } from "./list-written-lessons";

/** What stands for something lessons teach, by its id: the picture of the first of them that has one. */
export async function loadFirstPictures(
  taught: readonly { id: string; lessonId: string }[],
): Promise<ReadonlyMap<string, LessonIcon>> {
  if (taught.length === 0) {
    return new Map();
  }

  const lessonIds = await sortByTeaching([...new Set(taught.map(({ lessonId }) => lessonId))]);
  const covers = await loadLessonCovers({ lessonIds });
  const placeOf = new Map(lessonIds.map((id, place) => [id, place]));

  const lastFirst = taught.toSorted(
    (a, b) => (placeOf.get(b.lessonId) ?? 0) - (placeOf.get(a.lessonId) ?? 0),
  );

  return new Map(
    lastFirst.flatMap(({ id, lessonId }): [string, LessonIcon][] => {
      const picture = covers.get(lessonId)?.picture;
      return picture ? [[id, picture]] : [];
    }),
  );
}
