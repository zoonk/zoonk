import { isDeepStrictEqual } from "node:util";
import { type AcademyCourseKind, type TransactionClient } from "@zoonk/db";
import { COMPANY_WRITER } from "../../../library/courses/whole-course";
import { type FixScope } from "../../_utils/fix-scope";
import { listPictureIds } from "./attachments";
import { type ScreenList, type ScreenSnapshot, type StoredScreens } from "./schema";

/** What a lesson may show: public material, and a company's private material in its team's lessons. */
export function readableByItsLearners({ scope, teamOnly }: { scope: FixScope; teamOnly: boolean }) {
  return scope.kind === "company" && teamOnly
    ? { OR: [{ visibility: "public" as const }, { organizationId: scope.organizationId }] }
    : { visibility: "public" as const };
}

type Checked = Pick<StoredScreens, "after" | "attached" | "before"> & {
  list?: ScreenList;
  page?: AcademyCourseKind | null;
  problems: string[];
  scope: FixScope;
  teamOnly: boolean;
};

/** Each picture is one the company just sent, one the lesson had, or a checked one its readers may see. */
async function checkPictures(
  db: TransactionClient,
  { after, attached = [], before, list, page, problems, scope, teamOnly }: Checked,
) {
  const sent = new Set(attached.map(({ id }) => id));

  const ids = after.screens
    .flatMap((screen) => listPictureIds(screen))
    .filter((id) => !sent.has(id));

  const found =
    ids.length > 0
      ? await db.query.mediaAssets.findMany({
          columns: { checkOwedAt: true, id: true, model: true },
          where: {
            id: { in: ids },
            kind: "image",
            ownerId: { isNull: true },
            ...readableByItsLearners({ scope, teamOnly }),
          },
        })
      : [];

  const kept = new Set(before.screens.flatMap((screen) => listPictureIds(screen)));

  const usable = new Set([
    ...sent,
    ...found.flatMap(({ checkOwedAt, id }) => (kept.has(id) || checkOwedAt === null ? [id] : [])),
  ]);

  const drawn = new Set(
    page ? found.flatMap(({ id, model }) => (model === COMPANY_WRITER ? [] : [id])) : [],
  );

  for (const [index, screen] of after.screens.entries()) {
    if (listPictureIds(screen).some((id) => drawn.has(id))) {
      problems.push(
        `screens[${String(index)}].mediaAssetId: our AI drew this one, and a lesson on your page shows the real product. Attach a picture you took.`,
      );
    }

    if (!listPictureIds(screen).every((id) => usable.has(id))) {
      const path = `screens[${String(index)}]`;

      problems.push(
        list?.screens[index]?.attachment
          ? `${path}.attachment: there's no such picture. Attach it again and use the id that answers.`
          : `${path}.mediaAssetId: choose an existing public picture that has passed its check.`,
      );
    }
  }
}

export async function checkScreenReferences(
  db: TransactionClient,
  {
    mediaLinks = [],
    newItems,
    ...checked
  }: Checked & Pick<StoredScreens, "mediaLinks" | "newItems">,
) {
  const { after, problems, scope, teamOnly } = checked;
  const readable = readableByItsLearners({ scope, teamOnly });

  const sourceIds = after.screens.flatMap((screen) => [
    ...(screen.sourceId ? [screen.sourceId] : []),
    ...screen.sources.map(({ sourceId }) => sourceId),
  ]);

  const itemIds = after.screens.flatMap(({ itemId }) =>
    itemId && !newItems.some(({ id }) => id === itemId) ? [itemId] : [],
  );

  const [sources, items, words, sentences] = await Promise.all([
    sourceIds.length > 0
      ? db.query.sources.findMany({
          columns: { id: true },
          where: { id: { in: [...sourceIds] }, ownerId: { isNull: true }, ...readable },
        })
      : [],
    itemIds.length > 0
      ? db.query.items.findMany({ columns: { id: true }, where: { id: { in: [...itemIds] } } })
      : [],
    after.words.length > 0
      ? db.query.words.findMany({ where: { id: { in: after.words.map(({ id }) => id) } } })
      : [],
    after.sentences.length > 0
      ? db.query.sentences.findMany({ where: { id: { in: after.sentences.map(({ id }) => id) } } })
      : [],
    checkPictures(db, checked),
  ]);

  for (const [index, screen] of after.screens.entries()) {
    const path = `screens[${String(index)}]`;

    if (
      [screen.sourceId, ...screen.sources.map((row) => row.sourceId)].some(
        (id) => id && !sources.some((row) => row.id === id),
      )
    ) {
      problems.push(`${path}.citation: choose an existing public source.`);
    }

    if (
      screen.itemId &&
      !items.some((row) => row.id === screen.itemId) &&
      !newItems.some((row) => row.id === screen.itemId)
    ) {
      problems.push(`${path}.itemId: the linked practice item is missing. Replace this check.`);
    }
  }

  const created = new Set(
    mediaLinks.flatMap((link) => ("create" in link && link.create ? [link.id] : [])),
  );

  for (const [index, word] of after.words.entries()) {
    if (
      !created.has(word.id) &&
      !words.some(
        (row) =>
          row.id === word.id &&
          row.word === word.word &&
          row.audioUrl === word.audioUrl &&
          row.romanization === word.romanization,
      )
    ) {
      problems.push(
        `words[${String(index)}]: the word or recording changed. Review the current shared word.`,
      );
    }
  }

  for (const [index, sentence] of after.sentences.entries()) {
    if (
      !created.has(sentence.id) &&
      !sentences.some(
        (row) =>
          row.id === sentence.id &&
          row.sentence === sentence.sentence &&
          row.audioUrl === sentence.audioUrl &&
          row.romanization === sentence.romanization,
      )
    ) {
      problems.push(
        `sentences[${String(index)}]: the sentence or recording changed. Review the current shared sentence.`,
      );
    }
  }
}

export function changedRows(
  before: ScreenSnapshot["words"] | ScreenSnapshot["sentences"],
  after: ScreenSnapshot["words"] | ScreenSnapshot["sentences"],
) {
  return before
    .filter((row) => !after.some((next) => next.id === row.id && isDeepStrictEqual(next, row)))
    .map(({ id }) => id);
}

export function screenItemIds(snapshot: ScreenSnapshot): string[] {
  return snapshot.screens.flatMap(({ itemId }) => itemId ?? []);
}
