import "server-only";
import { type TransactionClient, db, eq, tables } from "@zoonk/db";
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
  const iconOf = new Map(named.map(({ identityKey, name }) => [identityKey, ids[name]]));

  const lessons = await tx.query.lessons.findMany({
    columns: { iconId: true, id: true, identityKey: true },
    orderBy: { id: "asc" },
    where: { identityKey: { in: [...iconOf.keys()] }, organizationId },
  });

  const wrong = lessons.flatMap(({ iconId, id, identityKey }) => {
    const its = iconOf.get(identityKey);
    return its && its !== iconId ? [{ iconId: its, id }] : [];
  });

  // In the lessons' own order, so two of these at once wait for each other and never both for good.
  await inTurn(wrong, ({ iconId, id }) =>
    tx.update(tables.lessons).set({ iconId }).where(eq(tables.lessons.id, id)),
  );
}
