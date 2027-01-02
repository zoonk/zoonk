import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { loadLessonIcons } from "../../lesson-player/_utils/lesson-marks";
import { findPictureIds } from "../../library/drawings/drawing-pictures";
import { type LessonIcon } from "../../library/icons/lesson-icon-contract";
import { type Requirement } from "../../requirements/requirement-contract";

/** The same at the end of every law's course. */
const LAST_QUESTIONS_PICTURE = "exam paper";

function listNames({ lessons }: Pick<Requirement, "lessons">): string[] {
  return [...lessons.map(({ picture }) => picture), LAST_QUESTIONS_PICTURE];
}

/** What a lesson's own row has, so whoever learns sees the one their company saw: `lesson_icons.id`, in the card's order. */
export async function findLawLessonIcons(
  card: Pick<Requirement, "lessons">,
  client: TransactionClient,
): Promise<(string | null)[]> {
  const names = listNames(card);
  const ids = await findPictureIds(names, client);
  return names.map((name) => ids[name] ?? null);
}

/** Each lesson's picture from its law's card, in the card's order, written or not. After them come the last questions. */
export async function readLawLessonPictures(
  card: Pick<Requirement, "lessons">,
  client: TransactionClient = db,
): Promise<(place: number) => LessonIcon | null> {
  const ids = await findLawLessonIcons(card, client);
  const icons = await loadLessonIcons(ids.filter((id) => id !== null));

  return function findPicture(place) {
    return icons.get(ids[place] ?? "") ?? null;
  };
}
