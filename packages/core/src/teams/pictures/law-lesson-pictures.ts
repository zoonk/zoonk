import "server-only";
import { type TransactionClient, db, matching, tables } from "@zoonk/db";
import { inTurn } from "../../_utils/in-turn";
import { loadLessonIcons } from "../../lesson-player/_utils/lesson-marks";
import { findPictureIds } from "../../library/drawings/drawing-pictures";
import { type LessonIcon } from "../../library/icons/lesson-icon-contract";
import { type Requirement } from "../../requirements/requirement-contract";
import { listLawLessons } from "../required/_utils/law-lessons";

/** The same at the end of every law's course. */
const LAST_QUESTIONS_PICTURE = "exam paper";

function listNames({ lessons }: Pick<Requirement, "lessons">): string[] {
  return [...lessons.map(({ picture }) => picture), LAST_QUESTIONS_PICTURE];
}

/** Each lesson's picture from its law's card, in the card's order, written or not. After them come the last questions. */
export async function readLawLessonPictures(
  card: Pick<Requirement, "lessons">,
  client: TransactionClient = db,
): Promise<(place: number) => LessonIcon | null> {
  const names = listNames(card);
  const ids = await findPictureIds(names, client);
  const icons = await loadLessonIcons(Object.values(ids));

  return function findPicture(place) {
    const name = names[place];
    return icons.get(ids[name ?? ""] ?? "") ?? null;
  };
}

/**
 * Each lesson has its card's picture as its own, so whoever learns sees the one their company saw. A name the library
 * doesn't have yet leaves the lesson as it is.
 */
export async function keepLawLessonPictures(
  tx: TransactionClient,
  { cards, organizationId }: { cards: readonly Requirement[]; organizationId: string },
): Promise<void> {
  const named = cards.flatMap((card) => {
    const names = listNames(card);

    return listLawLessons({ card, language: "en" }).map(({ identityKey }, place) => ({
      identityKey,
      name: names[place] ?? "",
    }));
  });

  const ids = await findPictureIds([...new Set(named.map(({ name }) => name))], tx);
  const byIcon = Map.groupBy(named, ({ name }) => ids[name]);

  await inTurn(byIcon, async ([iconId, lessons]) => {
    if (iconId) {
      await tx
        .update(tables.lessons)
        .set({ iconId })
        .where(
          matching.lessons({
            OR: [{ iconId: { isNull: true } }, { iconId: { ne: iconId } }],
            identityKey: { in: lessons.map(({ identityKey }) => identityKey) },
            organizationId,
          }),
        );
    }
  });
}
