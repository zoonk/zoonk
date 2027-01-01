import "server-only";
import { loadLessonIcons } from "../../lesson-player/_utils/lesson-marks";
import { findPictureIds } from "../../library/drawings/drawing-pictures";
import { type LessonIcon } from "../../library/icons/lesson-icon-contract";
import { type Requirement } from "../../requirements/requirement-contract";

/** The same at the end of every law's course. */
export const LAST_QUESTIONS_PICTURE = "exam paper";

/** Each lesson's picture from its law's card, in the card's order, written or not. After them come the last questions. */
export async function readLawLessonPictures({
  lessons,
}: Pick<Requirement, "lessons">): Promise<(place: number) => LessonIcon | null> {
  const names = [...lessons.map(({ picture }) => picture), LAST_QUESTIONS_PICTURE];
  const ids = await findPictureIds(names);
  const icons = await loadLessonIcons(Object.values(ids));

  return function findPicture(place) {
    const name = names[place];
    return icons.get(ids[name ?? ""] ?? "") ?? null;
  };
}
